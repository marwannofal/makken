"""AJAX GET/POST endpoint for editing a partner's agreement details from /market-needs/<pk>/sponsors/."""
from datetime import date
import json
import uuid
from pathlib import Path

from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.db import transaction
from django.http import JsonResponse
from django.shortcuts import get_object_or_404
from django.urls import reverse
from django.views.decorators.http import require_http_methods

from access_control.enforcement import denied, module_view
from access_control.policy import for_request
from access_control.regions import scoped
from agreement_clauses.models import AgreementClassification, AgreementOption, OptionKind
from partnerships.models import (
    Partnership,
    PartnershipType,
    PreliminaryAgreementType,
    RenewalRule,
    TeamMemberRole,
    WillingnessAttachment,
)
from partnerships.willingness import (
    LEGACY_TYPE_BY_NAME,
    safe_filename,
    validate_attachment,
    willingness_storage,
)
from partnerships.willingness_workflow import (
    WillingnessDetailsForm,
    apply_willingness_details,
    details_initial,
    existing_team_rows,
    parse_teams_payload,
    save_partnership_teams,
)
from regions.models import Region
from .models import Need, SupportAttachment


def _date_iso(val):
    if isinstance(val, date):
        return val.isoformat()
    return str(val or "")


def _build_payload(partnership, need_id=None):
    init = details_initial(partnership)
    exp = partnership.ends_on or partnership.calculated_expiry
    attachments = [
        {
            "id": getattr(att, "pk"),
            "name": att.original_name,
            "size": att.size,
            "download_url": reverse("partnerships:attachment_download", args=[getattr(partnership, "pk"), getattr(att, "pk")]),
        }
        for att in partnership.willingness_attachments.order_by("-uploaded_at", "-id")
    ]
    if need_id:
        for satt in SupportAttachment.objects.filter(sponsorship__need_id=need_id, sponsorship__partnership=partnership).order_by('-uploaded_at', '-id'):
            attachments.append({
                'id': getattr(satt, 'pk'),
                'name': satt.original_name,
                'size': satt.size,
                'download_url': reverse('market_needs:download', args=[need_id, getattr(satt, 'pk')]),
            })
    catalogs = {
        "partnership_types": [
            {"id": getattr(pt, "pk"), "name": pt.name}
            for pt in PartnershipType.objects.filter(is_active=True).order_by("id")
        ],
        "renewal_rules": [{"value": v, "label": lbl} for v, lbl in RenewalRule.choices],
        "partnership_statuses": [
            {"id": getattr(opt, "pk"), "name": opt.name}
            for opt in AgreementOption.objects.filter(kind=OptionKind.STATUS, is_active=True).order_by("id")
        ],
        "signing_regions": [
            {"id": getattr(reg, "pk"), "name": reg.name}
            for reg in Region.objects.filter(is_active=True).order_by("name")
        ],
        "agreement_classifications": [
            {"id": getattr(cls, "pk"), "name": cls.name}
            for cls in AgreementClassification.objects.filter(is_active=True).order_by("id")
        ],
        "team_roles": [{"value": v, "label": lbl} for v, lbl in TeamMemberRole.choices],
    }
    return {
        "ok": True,
        "partnership": {
            "id": getattr(partnership, "pk"),
            "name": partnership.name,
            "agreement_number": partnership.agreement_number or "",
            "partnership_type": partnership.partnership_type_id or "",
            "signed_on": _date_iso(init.get("signed_on")),
            "starts_on": _date_iso(init.get("starts_on")),
            "duration_months": init.get("duration_months") or "",
            "calculated_expiry": exp.strftime("%d/%m/%Y") if exp else "",
            "renewal_rule": init.get("renewal_rule") or "",
            "partnership_status": init.get("partnership_status") or "",
            "signing_region": init.get("signing_region") or "",
            "signing_city": init.get("signing_city") or "",
            "headquarters_city": init.get("headquarters_city") or "",
            "agreement_classification": init.get("agreement_classification") or "",
            "institution_signatory": init.get("institution_signatory") or "",
            "institution_signatory_title": init.get("institution_signatory_title") or "",
            "institution_rep_name": init.get("institution_rep_name") or "",
            "institution_rep_email": init.get("institution_rep_email") or "",
            "institution_rep_phone": init.get("institution_rep_phone") or "",
            "partner_signatory": init.get("partner_signatory") or "",
            "partner_signatory_title": init.get("partner_signatory_title") or "",
            "partner_rep_email": init.get("partner_rep_email") or "",
            "partner_rep_phone": init.get("partner_rep_phone") or "",
        },
        "attachments": attachments,
        "teams": existing_team_rows(partnership),
        "catalogs": catalogs,
    }


@module_view("market_needs")
@login_required(login_url="accounts:login")
@require_http_methods(["GET", "POST"])
def partner_agreement(request, pk, partner_pk):
    get_object_or_404(scoped(Need.objects.all(), request.user), pk=pk)
    partnership = get_object_or_404(
        scoped(Partnership.objects.all(), request.user).prefetch_related("willingness_attachments", "team_members"),
        pk=partner_pk,
    )

    if request.method == "GET":
        return JsonResponse(_build_payload(partnership, need_id=pk))

    # POST: validate & save sections 03, 06, 07, 08 without altering development_state
    pol = for_request(request)
    if not pol.superuser and not pol.can('partnerships', 'edit'):
        return denied(request, 'تتطلب هذه العملية صلاحية تعديل الشراكات.')
    details_form = WillingnessDetailsForm(
        request.POST,
        prefix="details",
        partnership=partnership,
        require_term_fields=False,
    )
    errors = {}
    if not details_form.is_valid():
        for fname, flist in details_form.errors.items():
            errors[fname] = " ".join(str(x) for x in flist)

    raw_pt = (request.POST.get("agreement_partnership_type") or "").strip()
    selected_pt = None
    if raw_pt:
        if raw_pt.isdigit():
            selected_pt = PartnershipType.objects.filter(pk=int(raw_pt)).first()
        if selected_pt is None:
            errors["agreement_partnership_type"] = "نوع الشراكة المحدد غير صالح."

    uploads = request.FILES.getlist("attachments")
    if len(uploads) > 20:
        errors["attachments"] = "الحد الأقصى 20 مرفقًا في المرة الواحدة."
    else:
        for up in uploads:
            try:
                validate_attachment(up)
            except Exception as exc:
                msg = getattr(exc, "messages", None)
                errors["attachments"] = " ".join(msg) if msg else str(exc)
                break

    parsed_teams = None
    try:
        parsed_teams = parse_teams_payload(request.POST.get("teams_json", "[]"))
    except Exception as exc:
        msg = getattr(exc, "messages", None)
        errors["teams_json"] = " ".join(msg) if msg else str(exc)

    if errors:
        return JsonResponse(
            {"ok": False, "error": "يرجى مراجعة الحقول الموضحة أدناه.", "errors": errors},
            status=400,
        )

    saved_paths = []
    storage = willingness_storage()
    try:
        with transaction.atomic():
            locked = Partnership.objects.select_for_update().get(pk=getattr(partnership, "pk"))
            apply_willingness_details(locked, details_form.cleaned_data, skip_partnership_type_if_empty=True)
            if selected_pt is not None:
                locked.partnership_type = selected_pt
                locked.preliminary_agreement_type = LEGACY_TYPE_BY_NAME.get(
                    selected_pt.name, PreliminaryAgreementType.OTHER
                )
            elif raw_pt == "":
                # Keep existing unless explicitly cleared? Leave existing intact if blank.
                pass

            for up in uploads:
                fname = "willingness/" + uuid.uuid4().hex + Path(up.name).suffix.lower()
                saved_paths.append(fname)
                actual = storage.save(fname, up)
                if actual != fname:
                    saved_paths.append(actual)
                WillingnessAttachment.objects.create(
                    partnership=locked,
                    file=actual,
                    original_name=safe_filename(up.name),
                    size=up.size,
                    content_type=getattr(up, "verified_content_type", up.content_type or "application/octet-stream"),
                    uploaded_by=request.user,
                )

            locked.version += 1
            locked.save()
            if locked.signed_on or locked.starts_on or locked.partnership_type_id:
                locked.ensure_agreement_number()
            save_partnership_teams(locked, parsed_teams or [])
    except Exception as exc:
        for p in saved_paths:
            try:
                storage.delete(p)
            except Exception:
                pass
        return JsonResponse({"ok": False, "error": f"تعذّر حفظ بيانات الاتفاقية: {exc}"}, status=500)

    messages.success(request, f"تم حفظ بيانات الاتفاقية للجهة «{partnership.name}» بنجاح.")
    return JsonResponse({"ok": True, "message": "تم حفظ بيانات الاتفاقية بنجاح."})
