from access_control.enforcement import module_view, service_operation
# MAKKEN RBAC INTEGRATION v1

from core.dependencies import DependencyBlocked, ensure_allowed, blocked_context
# MAKKEN LINKED RECORD PROTECTION v1
import json
import uuid
from decimal import Decimal
from urllib.parse import urlencode

from django.conf import settings
from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.core import signing
from django.core.exceptions import RequestDataTooBig, TooManyFilesSent
from django.core.paginator import Paginator
from core.pagination import resolve_page_size
from django.db import IntegrityError, OperationalError
from django.db.models import Count, Q, F, FloatField, Value
from django.db.models.functions import Cast, Round
from django.db.models.deletion import ProtectedError
from django.http import FileResponse, Http404, JsonResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import reverse
from django.views.decorators.http import require_http_methods, require_GET

from accounts.security import add_login_headers
from specializations.models import Specialization
from training_programs.models import TrainingProgram
from expense_items.models import ExpenseItem
from sponsorship_shapes.models import SponsorshipShape
from care_states.models import StateColor, DevelopmentState
from .models import Need, NeedStatus, Sponsorship, SponsorshipStatus, SupportAttachment
from .forms import NeedForm, MatchFilterForm, FollowupForm
from .matching import candidates, explain, matching_offerings
from .funding import expense_funding, development_timeline, level_labels
from . import services
from access_control.regions import scoped, history as regional_history

SALT = "makken.market-needs.v2-expense-allocations"
AGE = 20 * 60


def token(request, need=None, operation="save", record=None, org=None):
    return signing.dumps({"user": request.user.pk, "id": need.pk if need else None, "version": need.version if need else None,
                          "operation": operation, "record": record.pk if record else None, "record_version": record.version if record else None,
                          "org": org.pk if org else None, "nonce": str(uuid.uuid4())}, salt=SALT, compress=True)


def load_token(request, pk, operations):
    raw = request.POST.get("snapshot", "")
    if len(raw) > 4096:
        raise signing.BadSignature
    data = signing.loads(raw, salt=SALT, max_age=AGE)
    if not isinstance(data, dict) or data.get("user") != request.user.pk or data.get("id") != pk or data.get("operation") not in operations:
        raise signing.BadSignature
    return data


def base(request, heading, active="market_needs"):
    name = request.user.get_short_name() or request.user.get_username()
    return {"page_heading": heading, "active_page": active, "display_name": name, "avatar_initial": name[:1]}


def query(actor=None):
    return scoped(Need.objects.all(), actor).select_related("sector", "specialization", "program").prefetch_related("regions").annotate(approved_count=Count("sponsorships", filter=Q(sponsorships__status=SponsorshipStatus.APPROVED), distinct=True)).order_by("-pk")


def funding_details(need):
    need.funding_lines = expense_funding(need)
    need.allocated_support = sum((line.approved_amount for line in need.funding_lines), Decimal("0.00"))
    need.unallocated_support = need.approved_support - need.allocated_support
    from .models import percentage
    need.allocated_percent = percentage(need.allocated_support, need.total_cost)


def sponsorship_query(need, actor=None):
    return scoped(need.sponsorships.all(), actor).select_related("partnership__development_state", "partnership__entity", "partnership__partnership_status", "updated_by", "level", "need").prefetch_related(
        "attachments", "allocations__expense_line__expense_item", "partnership__development_history",
    )


def failure(exc):
    if isinstance(exc, services.InvalidForm):
        return "راجع الحقول الموضحة أدناه. لم تُحفظ أي تغييرات.", 400
    if isinstance(exc, signing.BadSignature):
        return "انتهت صلاحية النموذج أو تغيّر محتواه. حدّث الصفحة وحاول مجددًا.", 409
    if isinstance(exc, services.Conflict):
        return str(exc), 409
    return "تعذّر إتمام العملية بسبب تغيير متزامن أو ارتباط قائم. حدّث الصفحة وحاول مجددًا؛ لم يُحفظ تغيير جزئي.", 409


def initial(need):
    if not need:
        return {"lines": "[]", "is_active": "1", "duration_days": 0, "duration_months": 0, "duration_years": 0}
    data = {name: getattr(need, name) for name in ("title", "description", "duration_days", "duration_months", "duration_years", "source", "beneficiaries", "observed_on")}
    data.update(sector=need.sector_id, specialization=need.specialization_id, program=need.program_id,
                regions=list(need.regions.values_list("pk", flat=True)), concerned_departments=list(need.concerned_departments.values_list("pk", flat=True)), is_active="1" if need.is_active else "0",
                search_states=list(need.search_states or []), search_scopes=list(need.search_scopes or []),
                lines=json.dumps([{"expense": line.expense_item_id, "shape": line.sponsorship_shape_id, "amount": str(line.amount)} for line in need.expense_lines.all()]))
    return data


def catalog(need):
    old_expenses = list(need.expense_lines.values_list("expense_item_id", flat=True)) if need else []
    old_shapes = list(need.expense_lines.values_list("sponsorship_shape_id", flat=True)) if need else []
    programs = TrainingProgram.objects.filter(Q(is_active=True) | Q(pk=need.program_id if need else None)).prefetch_related("expense_items")
    return {
        "specializations": list(Specialization.objects.filter(Q(is_active=True) | Q(pk=need.specialization_id if need else None)).values("id", "name", "sector_id", "is_active")),
        "expenses": list(ExpenseItem.objects.filter(Q(is_active=True) | Q(pk__in=old_expenses)).values("id", "name", "is_active")),
        "shapes": list(SponsorshipShape.objects.filter(Q(is_active=True) | Q(pk__in=old_shapes)).values("id", "name", "is_active")),
        "programs": [{"id": p.pk, "name": p.name, "category": p.get_category_display(), "type": "تدريبي" if p.is_training else "تشغيلي", "expenses": [e.pk for e in p.expense_items.all() if e.is_active]} for p in programs],
        "original_program": need.program_id if need else None, "original_sector": need.sector_id if need else None,
        "old_expenses": old_expenses,
        "funded_program_snapshot": {"category": need.program_category, "type": need.training_type} if need and need.approved_support else None,
    }


HIGHLIGHT_SESSION_KEY = "market_needs_highlighted_pk"


@module_view('market_needs')
@login_required(login_url="accounts:login")
@require_http_methods(["GET", "POST"])
def editor(request, pk=None):
    need = get_object_or_404(query(request.user), pk=pk) if pk else None
    if need and need.status == NeedStatus.COMPLETE and request.method == "GET":
        messages.warning(request, "لا يمكن تعديل بطاقة مكتملة الدعم؛ يُسمح بالمشاهدة فقط.")
        return add_login_headers(redirect("market_needs:index"))
    context = base(request, "إضافة / تعديل بطاقة حاجة السوق وفقًا للتخصص", "market_need_editor")
    form = NeedForm(initial=initial(need), instance=need, actor=request.user)
    snapshot, status = token(request, need), 200
    if request.method == "POST":
        try:
            if int(request.META.get("CONTENT_LENGTH") or 0) > 6 * 1024 * 1024:
                raise signing.BadSignature
            payload = load_token(request, pk, {"save"})
            snapshot = request.POST["snapshot"]
            form = NeedForm(request.POST, request.FILES, instance=need, actor=request.user)
            saved = services.save_need(request.POST, request.user, pk, payload["version"], payload["nonce"], files=request.FILES)
            messages.success(request, "تم حفظ بطاقة حاجة السوق بنجاح.")
            request.session[HIGHLIGHT_SESSION_KEY] = saved.pk
            return add_login_headers(redirect("market_needs:index"))
        except DependencyBlocked as exc:
            context.update(blocked_context(exc))
            status = 409
        except (services.Conflict, services.InvalidForm, signing.BadSignature, IntegrityError, ProtectedError, OperationalError) as exc:
            context["error"], status = failure(exc)
            if isinstance(exc, services.InvalidForm):
                form = exc.form
    state_colors = StateColor.objects.in_bulk()
    editor_state_options = [{"choice": choice, "state": state_colors.get(choice.data["value"])} for choice in form["search_states"]]
    from accounts.models import Department
    dept_tree = list(Department.objects.filter(is_active=True).order_by('parent_id', 'name').values('id', 'name', 'parent_id', 'kind'))
    context.update(need=need, form=form, state_options=editor_state_options, snapshot=snapshot, catalog=catalog(need), dept_tree=dept_tree)
    return add_login_headers(render(request, "market_needs/editor.html", context, status=status))


@module_view('market_needs')
@login_required(login_url="accounts:login")
@require_http_methods(["GET", "POST"])
def index(request):
    return _render_index(request, sponsors_hub=False)


@module_view('market_needs')
@login_required(login_url="accounts:login")
@require_GET
def sponsors_hub(request):
    return _render_index(request, sponsors_hub=True)


def _render_index(request, sponsors_hub=False):
    heading = "محرك الرعاة" if sponsors_hub else "إدارة بطاقات حاجة السوق وفقًا للتخصص"
    context, status = base(request, heading), 200
    if sponsors_hub:
        context["active_page"] = "market_needs_sponsors"
    if request.method == "POST":
        try:
            raw_pk = request.POST.get("card", "")
            if not raw_pk.isascii() or not raw_pk.isdigit():
                raise signing.BadSignature
            payload = load_token(request, int(raw_pk), {"toggle", "delete"})
            services.card_action(payload["id"], payload["version"], payload["operation"], request.user)
            messages.success(request, "تم تحديث بطاقة الحاجة بنجاح.")
            return add_login_headers(redirect("market_needs:index"))
        except DependencyBlocked as exc:
            context.update(blocked_context(exc))
            status = 409
        except (services.Conflict, signing.BadSignature, IntegrityError, ProtectedError, OperationalError) as exc:
            context["error"], status = failure(exc)
    q, active, state = request.GET.get("q", "").strip()[:200], request.GET.get("active", ""), request.GET.get("state", "")
    items = query(request.user).alias(displayed_percent=Round(Cast("approved_support", FloatField()) * Value(100.0) / Cast("total_cost", FloatField()), 2))
    if active in {"1", "0"}:
        items = items.filter(is_active=active == "1")
    if sponsors_hub:
        items = items.exclude(status=NeedStatus.NEW)
        if state in NeedStatus.values and state != NeedStatus.NEW:
            items = items.filter(status=state)
    else:
        items = items.filter(status=NeedStatus.NEW)
        state = ''
    for word in q.split()[:12]:
        search = Q(title__icontains=word) | Q(sector__name__icontains=word) | Q(specialization__name__icontains=word) | Q(regions__name__icontains=word) | Q(program_name__icontains=word) | Q(training_type__icontains=word)
        labels = [key for key, label in NeedStatus.choices if word in label]
        search |= Q(status__in=labels)
        if word.replace("MKT-", "").isdigit():
            search |= Q(pk=int(word.replace("MKT-", "")))
        from partnerships.financial import MoneyField
        from django import forms
        try:
            value = MoneyField().clean(word.rstrip("%٪"))
            search |= Q(total_cost=value) | Q(approved_support=value)
            search |= Q(displayed_percent=float(value))
            if value == value.to_integral_value():
                search |= Q(beneficiaries=int(value))
        except DependencyBlocked as exc:
            context.update(blocked_context(exc))
            status = 409
        except forms.ValidationError:
            pass
        if "تحالف" in word:
            search |= Q(approved_count__gt=1)
        if "فردي" in word:
            search |= Q(approved_count=1, approved_support=F("total_cost"))
        if word in {"جزئية", "جزئي"}:
            search |= Q(approved_count=1, approved_support__lt=F("total_cost"))
        if word in {"نشط", "active"}:
            search |= Q(is_active=True)
        if word in {"موقوف", "inactive"}:
            search |= Q(is_active=False)
        items = items.filter(search)
    distinct_items = items.distinct()
    highlighted_pk = request.session.pop(HIGHLIGHT_SESSION_KEY, None) if request.method == "GET" else None
    page_number = request.GET.get("page")
    per_page = resolve_page_size(request, 10)
    if highlighted_pk and not page_number:
        ordered_pks = list(distinct_items.values_list("pk", flat=True))
        if highlighted_pk in ordered_pks:
            page_number = (ordered_pks.index(highlighted_pk) // per_page) + 1
    page = Paginator(distinct_items, per_page).get_page(page_number)
    rows = [{"need": need, "toggle": token(request, need, "toggle"), "delete": token(request, need, "delete")} for need in page]
    detail = None
    if request.GET.get("detail", "").isascii() and request.GET.get("detail", "").isdigit():
        detail = get_object_or_404(query(request.user).prefetch_related("expense_lines__expense_item", "expense_lines__sponsorship_shape", "sponsorships__partnership", "sponsorships__attachments"), pk=int(request.GET["detail"]))
        detail_sponsorships = sponsorship_query(detail, request.user).exclude(status=SponsorshipStatus.REJECTED)
        if detail.status == NeedStatus.COMPLETE:
            detail_sponsorships = detail_sponsorships.filter(status=SponsorshipStatus.APPROVED)
        detail.visible_sponsorships = detail_sponsorships
        funding_details(detail)
        context["history_page"] = Paginator(regional_history(detail.events, request.user).select_related("actor"), 20).get_page(request.GET.get("history_page"))
        context["history_query"] = urlencode({"q": q, "active": active, "state": state, "page": page.number, "detail": detail.pk})
    available_states = [c for c in NeedStatus.choices if c[0] != NeedStatus.NEW] if sponsors_hub else []
    context.update(rows=rows, page_obj=page, highlighted_pk=highlighted_pk, q=q, selected_active=active, selected_state=state, state_choices=available_states, sponsors_hub=sponsors_hub,
                   detail=detail, filter_query=urlencode({"q": q, "active": active, "state": state}))
    return add_login_headers(render(request, "market_needs/index.html", context, status=status))


@module_view('market_needs')
@login_required(login_url="accounts:login")
@require_http_methods(["GET", "POST"])
def followup(request, pk):
    need = get_object_or_404(query(request.user).prefetch_related("expense_lines__expense_item", "expense_lines__sponsorship_shape"), pk=pk)
    context, status = base(request, "البحث الذكي: محرك الرعاة المحتملون"), 200
    context["active_page"] = "market_needs_sponsors"
    funding_details(need)
    from partnerships.models import Scope as _ScopeFilter
    default_states = list(need.search_states or DevelopmentState.values)
    default_scopes = list(need.search_scopes or [val for val, _ in _ScopeFilter.choices])
    has_query_filters = any(k in request.GET for k in ("states", "scopes", "q"))
    if has_query_filters:
        filters = MatchFilterForm(request.GET)
        valid_filters = filters.is_valid()
        active_filter_data = filters.cleaned_data if valid_filters else {}
    else:
        filters = MatchFilterForm(initial={"states": default_states, "scopes": default_scopes})
        valid_filters = True
        active_filter_data = {"states": default_states, "scopes": default_scopes, "q": ""}
    followup_form, selected_record, operation = None, None, ""
    followup_snapshot = ""
    selected_org = None
    if request.method == "GET" and request.GET.get("operation") in {"notes", "approve", "edit_approve", "reject", "allocate", "details"}:
        record_id = request.GET.get("record", "")
        org_id = request.GET.get("org", "")
        if record_id.isascii() and record_id.isdigit():
            selected_record = get_object_or_404(sponsorship_query(need, request.user), pk=int(record_id))
            operation = request.GET["operation"]
            if operation != "details" and need.status == NeedStatus.COMPLETE:
                context["error"] = "بطاقة الحاجة مكتملة الدعم؛ تم إيقاف التعديل في محرك الرعاة."
                status = 409
                selected_record = None
                operation = ""
            else:
                if operation != "details":
                    from access_control.regions import require_write
                    require_write(request.user, need)
                    require_write(request.user, selected_record.partnership)
                followup_form = FollowupForm(initial={"notes": selected_record.notes}, operation=operation, need=need, record=selected_record)
                followup_snapshot = token(request, need, operation, selected_record)
                context["reopen_followup"] = operation != "details"
        elif org_id.isascii() and org_id.isdigit() and request.GET.get("operation") in {"approve", "reject", "details"}:
            selected_org = get_object_or_404(candidates(need, {}, exclude_linked=True, actor=request.user).select_related("partnership_status").prefetch_related("development_history"), pk=int(org_id))
            operation = request.GET["operation"]
            if operation != "details" and need.status == NeedStatus.COMPLETE:
                context["error"] = "بطاقة الحاجة مكتملة الدعم؛ تم إيقاف التعديل في محرك الرعاة."
                status = 409
                selected_org = None
                operation = ""
            else:
                if operation != "details":
                    from access_control.regions import require_write
                    require_write(request.user, need)
                    require_write(request.user, selected_org)
                selected_record = Sponsorship(need=need, partnership=selected_org, status=SponsorshipStatus.NEW, amount=Decimal("0.00"))
                followup_form = FollowupForm(operation=operation, need=need, record=selected_record)
                followup_snapshot = token(request, need, f"{operation}_org", org=selected_org)
                context["reopen_followup"] = operation != "details"
    if request.method == "POST":
        try:
            payload = load_token(request, pk, {"add", "notes", "approve", "edit_approve", "reject", "allocate", "approve_org", "reject_org"})
            operation = payload["operation"]
            followup_snapshot = request.POST.get("snapshot", "")
            if operation == "add":
                if not valid_filters:
                    raise services.Conflict("معايير البحث غير صالحة.")
                raw_ids = request.POST.getlist("organizations")
                if any(not value.isascii() or not value.isdigit() for value in raw_ids):
                    raise signing.BadSignature
                services.add_candidates(pk, payload["version"], [int(v) for v in raw_ids], filters.cleaned_data, request.user)
            elif operation in {"approve_org", "reject_org"}:
                from partnerships.models import Partnership as _P
                org_obj = get_object_or_404(scoped(_P.objects.all(), request.user, writable=True), pk=payload.get("org"))
                selected_record = Sponsorship(need=need, partnership=org_obj, status=SponsorshipStatus.NEW, amount=Decimal("0.00"))
                services.followup_org(pk, payload["version"], org_obj.pk, "approve" if operation == "approve_org" else "reject", request.POST, request.FILES, request.user)
            else:
                selected_record = get_object_or_404(scoped(Sponsorship.objects.select_related("partnership"), request.user), need=need, pk=payload.get("record"))
                services.followup(pk, payload["version"], payload["record"], payload["record_version"], operation, request.POST, request.FILES, request.user)
            messages.success(request, "تم حفظ المتابعة وتحديث حالة الدعم بنجاح.")
            keep_q = request.GET.copy()
            for drop_k in ("operation", "record", "org"):
                keep_q.pop(drop_k, None)
            qs_str = keep_q.urlencode()
            destination = reverse("market_needs:followup", args=[pk]) + (f"?{qs_str}" if qs_str else "")
            if request.headers.get("X-Requested-With") == "XMLHttpRequest":
                return add_login_headers(JsonResponse({"redirect": destination}))
            return add_login_headers(redirect(destination))
        except (services.Conflict, services.InvalidForm, signing.BadSignature, IntegrityError, ProtectedError, OperationalError, OSError, RequestDataTooBig, TooManyFilesSent) as exc:
            context["error"], status = failure(exc)
            if isinstance(exc, services.InvalidForm):
                followup_form = exc.form
                context["reopen_followup"] = True
            if request.headers.get("X-Requested-With") == "XMLHttpRequest":
                errors = exc.form.errors.get_json_data() if isinstance(exc, services.InvalidForm) else {}
                return add_login_headers(JsonResponse({"error": context["error"], "fields": errors}, status=status))
    if not valid_filters:
        status = 400
    # Search is a read-only GET. It never creates candidates or advances states.
    queryset = candidates(need, active_filter_data, actor=request.user).select_related("partnership_status") if valid_filters else candidates(need, actor=request.user).none()
    page = Paginator(queryset, resolve_page_size(request, 10)).get_page(request.GET.get("page"))
    sponsorships_qs = sponsorship_query(need, request.user)
    if need.status == NeedStatus.COMPLETE:
        sponsorships_qs = sponsorships_qs.filter(status__in=[SponsorshipStatus.APPROVED, SponsorshipStatus.REJECTED])
    linked_records = list(sponsorships_qs)
    auto_matched_orgs = list(queryset) if need.status != NeedStatus.COMPLETE else []
    unified_items = [("linked", r) for r in linked_records] + [("org", o) for o in auto_matched_orgs]
    record_page = Paginator(unified_items, resolve_page_size(request, 10, param="followup_per_page")).get_page(request.GET.get("followup_page"))
    from partnerships.models import Partnership
    from access_control.regions import can_write
    page_org_ids = [obj.partnership_id if kind == "linked" else obj.pk for kind, obj in record_page]
    editable_organizations = set(scoped(Partnership.objects.filter(pk__in=page_org_ids), request.user, writable=True).values_list('pk', flat=True))
    card_writable = can_write(request.user, need)
    shape_map = {}
    for organization_id, shape_id in matching_offerings(need).filter(partnership_id__in=page_org_ids).values_list("partnership_id", "sponsorship_shape_id"):
        shape_map.setdefault(organization_id, set()).add(shape_id)
    rows = []
    for kind, obj in record_page:
        if kind == "linked":
            obj.region_writable = card_writable and obj.partnership_id in editable_organizations
            rows.append({
                "record": obj,
                "is_linked": True,
                "detail_param": f"record={obj.pk}",
                "notes_token": token(request, need, "notes", obj),
                "approve_token": token(request, need, "approve", obj),
                "edit_approve_token": token(request, need, "edit_approve", obj),
                "reject_token": token(request, need, "reject", obj),
                "allocate_token": token(request, need, "allocate", obj),
                "allowed_lines": ",".join(str(line.pk) for line in need.funding_lines if line.sponsorship_shape_id in shape_map.get(obj.partnership_id, set())),
            })
        else:
            virtual = Sponsorship(need=need, partnership=obj, status=SponsorshipStatus.NEW, amount=Decimal("0.00"))
            virtual.region_writable = card_writable and obj.pk in editable_organizations
            rows.append({
                "record": virtual,
                "is_linked": False,
                "detail_param": f"org={obj.pk}",
                "notes_token": "",
                "approve_token": token(request, need, "approve_org", org=obj),
                "reject_token": token(request, need, "reject_org", org=obj),
                "allocate_token": "",
                "allowed_lines": ",".join(str(line.pk) for line in need.funding_lines if line.sponsorship_shape_id in shape_map.get(obj.pk, set())),
            })
    selected_row = None
    if operation == "details" and selected_record is not None:
        selected_record.region_writable = card_writable and scoped(Partnership.objects.filter(pk=selected_record.partnership_id), request.user, writable=True).exists()
        sel_shapes = set(matching_offerings(need).filter(partnership_id=selected_record.partnership_id).values_list("sponsorship_shape_id", flat=True))
        if selected_org is not None:
            selected_row = {
                "record": selected_record,
                "is_linked": False,
                "detail_param": f"org={selected_org.pk}",
                "approve_token": token(request, need, "approve_org", org=selected_org),
                "reject_token": token(request, need, "reject_org", org=selected_org),
                "allocate_token": "",
                "allowed_lines": ",".join(str(line.pk) for line in need.funding_lines if line.sponsorship_shape_id in sel_shapes),
            }
        else:
            selected_row = {
                "record": selected_record,
                "is_linked": True,
                "detail_param": f"record={selected_record.pk}",
                "approve_token": token(request, need, "approve", selected_record),
                "edit_approve_token": token(request, need, "edit_approve", selected_record),
                "reject_token": token(request, need, "reject", selected_record),
                "allocate_token": token(request, need, "allocate", selected_record),
                "allowed_lines": ",".join(str(line.pk) for line in need.funding_lines if line.sponsorship_shape_id in sel_shapes),
            }
    params = request.GET.copy()
    params.pop("page", None)
    params.pop("record", None)
    params.pop("org", None)
    params.pop("operation", None)
    context["history_page"] = Paginator(regional_history(need.events, request.user).select_related("actor"), 20).get_page(request.GET.get("history_page"))
    history_params = request.GET.copy()
    history_params.pop("history_page", None)
    context["history_query"] = history_params.urlencode()
    from partnerships.models import Scope as _Scope
    state_colors = StateColor.objects.in_bulk()
    state_options = [{"choice": choice, "state": state_colors.get(choice.data["value"])} for choice in filters["states"]]
    configured_states = [state_colors[s] for s in (need.search_states or []) if s in state_colors]
    scope_labels_map = dict(_Scope.choices)
    configured_scopes = [scope_labels_map[s] for s in (need.search_scopes or []) if s in scope_labels_map]
    context.update(state_colors=state_colors, state_options=state_options, configured_states=configured_states, configured_scopes=configured_scopes, need=need, filter_form=filters, matches=explain(need, page), page_obj=page, records=rows, add_token=token(request, need, "add"),
                   followup_form=followup_form or FollowupForm(need=need), selected_record=selected_record, selected_row=selected_row, operation=operation,
                   record_page=record_page, show_record_details=operation == "details" and selected_record is not None,
                   development_history=development_timeline(selected_record.partnership) if selected_record else [],
                   level_labels=level_labels(),
                   followup_snapshot=followup_snapshot,
                   filter_query=params.urlencode(), upload_limit=getattr(settings, "MAKKEN_SUPPORT_MAX_FILE_SIZE", 20 * 1024 * 1024),
                   upload_max_files=getattr(settings, "MAKKEN_SUPPORT_MAX_FILES", 20))
    return add_login_headers(render(request, "market_needs/followup.html", context, status=status))


@module_view('market_needs')
@login_required(login_url="accounts:login")
@require_GET
def download(request, pk, attachment_id):
    attachment = get_object_or_404(SupportAttachment.objects.select_related("sponsorship").filter(sponsorship_id__in=scoped(Sponsorship.objects.all(), request.user).values("pk")), pk=attachment_id, sponsorship__need_id=pk)
    try:
        source = attachment.file.open("rb")
    except (OSError, ValueError):
        raise Http404
    request._activity_target = attachment.sponsorship
    return add_login_headers(FileResponse(source, as_attachment=True, filename=attachment.original_name, content_type=attachment.content_type))

from .agreement_popup import partner_agreement  # noqa: E402,F401
