"""Bulk unit test suite verifying site-wide filter button consistency (بحث / مسح)
and ensuring filters only apply on explicit submission (no auto-submit on change)."""
from decimal import Decimal
from pathlib import Path

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.urls import reverse

from accounts.models import UserProfile
from care_states.models import DevelopmentState
from entities.models import Entity
from expense_items.models import ExpenseItem
from market_needs.models import ExpenseLine, Need
from partnerships.models import Partnership
from regions.models import Region
from sectors.models import Sector
from specializations.models import Specialization
from sponsorship_shapes.models import SponsorshipShape
from training_programs.models import TrainingProgram


LEGACY_FILTER_LABELS = (
    "تطبيق الفلاتر",
    ">إعادة ضبط<",
    ">إعادة تعيين الفلاتر<",
    ">تحديث نتائج البحث<",
    'id="btn-apply-filters" class="flex-btn flex-btn-primary flex-btn-sm">تطبيق</button>',
)


class SiteWideFilterConsistencyTests(TestCase):
    """Verify every filter page across Makken uses بحث/مسح and never auto-submits."""

    @classmethod
    def setUpTestData(cls):
        User = get_user_model()
        cls.admin = User.objects.create_superuser(
            username="filter_admin",
            email="filter_admin@makken.test",
            password="FilterAdminPass#2026!",
            first_name="مروان",
            last_name="نوفل",
        )
        UserProfile.objects.update_or_create(
            user=cls.admin,
            defaults={"must_change_password": False, "email_key": "filter_admin@makken.test"},
        )
        cls.region = Region.objects.create(name="منطقة الرياض الاختبارية", is_active=True)
        cls.sector = Sector.objects.create(name="قطاع التقنية الاختباري", is_active=True)
        cls.spec = Specialization.objects.create(name="تخصص البرمجة الاختباري", sector=cls.sector, is_active=True)
        cls.shape = SponsorshipShape.objects.create(name="رعاية نقدية اختبارية", is_active=True)
        cls.expense = ExpenseItem.objects.create(name="رسوم تدريب اختبارية", is_active=True)
        cls.program = TrainingProgram.objects.create(name="برنامج اختباري", category=TrainingProgram.Category.QUALIFYING_PROGRAM, is_active=True, is_training=True)
        cls.program.expense_items.add(cls.expense)
        cls.entity = Entity.objects.create(name="كيان اختباري", entity_type="government", is_active=True)
        cls.partnership = Partnership.objects.create(
            name="شركة اختبارية للفلاتر",
            representative="ممثل اختباري",
            phone="+966500001122",
            email="filter_co@makken.test",
            entity=cls.entity,
            scope="local",
            development_state_id=DevelopmentState.WILLINGNESS,
            financial_capacity=Decimal("50000.00"),
            is_active=True,
        )
        cls.need = Need.objects.create(
            title="بطاقة حاجة اختبارية للفلاتر",
            sector=cls.sector,
            specialization=cls.spec,
            program=cls.program,
            program_name=cls.program.name,
            program_category=cls.program.get_category_display(),
            training_type="تدريبي",
            description="وصف اختباري لبطاقة الحاجة.",
            duration=30,
            duration_unit="day",
            duration_days=30,
            source="مصدر اختباري",
            beneficiaries=20,
            total_cost=Decimal("10000.00"),
            requested_support=Decimal("10000.00"),
            observed_on="2026-11-01",
            created_by=cls.admin,
            is_active=True,
        )
        cls.need.regions.add(cls.region)
        ExpenseLine.objects.create(
            need=cls.need,
            expense_item=cls.expense,
            sponsorship_shape=cls.shape,
            amount=Decimal("10000.00"),
            position=0,
        )

    def setUp(self):
        self.client.force_login(self.admin)

    def test_all_filter_pages_use_unified_search_and_clear_labels(self):
        routes = [
            ("core:dashboard", {}),
            ("flex_analytics:index", {}),
            ("partnerships:all_index", {}),
            ("partnerships:capability_index", {}),
            ("partnerships:willingness_index", {}),
            ("partnerships:agreement_inquiries", {}),
            ("partnerships:achievement_report", {}),
            ("partnerships:sponsor_requests", {}),
            ("market_needs:index", {}),
            ("market_needs:sponsors_hub", {}),
            ("market_needs:followup", {"pk": self.need.pk}),
            ("program_execution:index", {}),
            ("service_providers:index", {}),
            ("makken_mail:work_index", {}),
            ("access_control:index", {}),
            ("access_control:roles", {}),
            ("access_control:activity", {}),
            ("regions:index", {}),
            ("sectors:index", {}),
            ("specializations:index", {}),
            ("entities:index", {}),
            ("levels:index", {}),
            ("expense_items:index", {}),
            ("training_programs:index", {}),
            ("sponsorship_shapes:index", {}),
            ("agreement_clauses:index", {}),
            ("accounts:departments", {}),
        ]
        for route_name, kwargs in routes:
            with self.subTest(route=route_name):
                res = self.client.get(reverse(route_name, kwargs=kwargs))
                self.assertEqual(res.status_code, 200, f"{route_name} returned {res.status_code}")
                html = res.content.decode("utf-8")
                self.assertIn("بحث", html, f"{route_name} missing بحث button")
                self.assertIn("مسح", html, f"{route_name} missing مسح button")
                for legacy in LEGACY_FILTER_LABELS:
                    self.assertNotIn(legacy, html, f"{route_name} still contains legacy label {legacy!r}")

    def test_no_filter_js_auto_submits_on_dropdown_change(self):
        root = Path(__file__).resolve().parent.parent
        dev_filter = (root / "partnerships/static/partnerships/development_filter.js").read_text(encoding="utf-8")
        self.assertNotIn("requestSubmit", dev_filter)
        self.assertNotIn(".submit()", dev_filter)
        for rel in (
            "core/static/core/js/dashboard.js",
            "flex_analytics/static/flex_analytics/flex_studio.js",
            "market_needs/static/market_needs/market.js",
            "market_needs/static/market_needs/execution.js",
        ):
            src = (root / rel).read_text(encoding="utf-8")
            self.assertNotIn("select.form.requestSubmit", src, f"Auto-submit found in {rel}")
            self.assertNotIn("select.form.submit", src, f"Auto-submit found in {rel}")

    def test_no_html_template_uses_inline_onchange_submit_for_filters(self):
        root = Path(__file__).resolve().parent.parent
        for tpl in root.rglob("*.html"):
            if any(part in {".git", "node_modules", "staticfiles", "media", ".venv", "venv"} for part in tpl.parts):
                continue
            text = tpl.read_text(encoding="utf-8")
            self.assertNotIn("this.form.submit", text, f"Inline auto-submit found in {tpl}")

    def test_explicit_get_filter_submission_and_clear_reset_across_major_modules(self):
        cases = [
            (reverse("partnerships:all_index"), {"q": "اختبارية", "status": "1"}),
            (reverse("partnerships:willingness_index"), {"q": "اختبارية", "status": "1"}),
            (reverse("partnerships:capability_index"), {"q": "اختبارية", "status": "1"}),
            (reverse("partnerships:agreement_inquiries"), {"q": "اختبارية"}),
            (reverse("partnerships:achievement_report"), {"q": "اختبارية"}),
            (reverse("partnerships:sponsor_requests"), {"q": "اختبارية"}),
            (reverse("market_needs:index"), {"q": "اختبارية", "active": "1"}),
            (reverse("market_needs:followup", args=[self.need.pk]), {"states": "willingness", "scopes": "local"}),
            (reverse("program_execution:index"), {"q": "اختبارية", "status": "new"}),
            (reverse("service_providers:index"), {"q": "اختبارية", "status": "active"}),
            (reverse("makken_mail:work_index"), {"q": "اختبارية"}),
            (reverse("access_control:index"), {"q": "filter_admin", "status": "1"}),
            (reverse("core:dashboard"), {"sector": str(self.sector.pk)}),
            (reverse("regions:index"), {"q": "الرياض", "status": "1"}),
            (reverse("sectors:index"), {"q": "التقنية", "status": "1"}),
        ]
        for url, params in cases:
            with self.subTest(url=url):
                filtered = self.client.get(url, params)
                self.assertEqual(filtered.status_code, 200)
                cleared = self.client.get(url)
                self.assertEqual(cleared.status_code, 200)

    def test_market_needs_split_new_vs_sponsors_hub(self):
        from market_needs.models import NeedStatus
        working_need = Need.objects.create(
            title="بطاقة قيد العمل لمحرك الرعاة",
            sector=self.sector,
            specialization=self.spec,
            program=self.program,
            program_name=self.program.name,
            program_category=self.program.get_category_display(),
            training_type="تدريبي",
            description="وصف اختباري.",
            duration=30,
            duration_unit="day",
            duration_days=30,
            source="مصدر اختباري",
            beneficiaries=15,
            total_cost=Decimal("5000.00"),
            requested_support=Decimal("5000.00"),
            observed_on="2026-11-01",
            status=NeedStatus.WORKING,
            created_by=self.admin,
            is_active=True,
        )
        # Page 1: بطاقات حاجة السوق (new only, has Add button, NO حالة الدعم filter, has تعديل)
        r_new = self.client.get(reverse("market_needs:index"))
        self.assertEqual(r_new.status_code, 200)
        self.assertContains(r_new, self.need.title)
        self.assertNotContains(r_new, working_need.title)
        self.assertContains(r_new, "إضافة بطاقة حاجة السوق")
        self.assertNotContains(r_new, 'id="market-state"')
        self.assertContains(r_new, f"/market-needs/{self.need.pk}/edit/")

        # Page 2: محرك الرعاة (non-new only, NO Add button, has حالة الدعم filter, ONLY مشاهدة + محرك الرعاة)
        r_hub = self.client.get(reverse("market_needs:sponsors_hub"))
        self.assertEqual(r_hub.status_code, 200)
        self.assertContains(r_hub, working_need.title)
        self.assertNotContains(r_hub, self.need.title)
        self.assertNotContains(r_hub, 'class="button button-primary" href="/market-needs/new/"')
        self.assertContains(r_hub, 'id="market-state"')
        self.assertNotContains(r_hub, f"/market-needs/{working_need.pk}/edit/")
        self.assertContains(r_hub, f"/market-needs/{working_need.pk}/sponsors/")

    def test_all_paginated_pages_default_to_10_rows_per_page(self):
        import re as _re
        from core.pagination import resolve_page_size
        # 1. Helper default is 10
        self.assertEqual(resolve_page_size(None), 10)

        # 2. Static audit: no production view passes 15/20/25/30/50 to resolve_page_size
        root = Path(__file__).resolve().parent.parent
        for py in root.rglob("*.py"):
            if any(part in {".git", "migrations", "tests", "__pycache__", ".venv", "venv"} for part in py.parts):
                continue
            if py.name.startswith("test_"):
                continue
            code = py.read_text(encoding="utf-8")
            bad = _re.findall(r"resolve_page_size\(\s*request\s*,\s*(?:15|20|25|30|50)\b", code)
            self.assertEqual(bad, [], f"Non-10 default found in {py}: {bad}")

        # 3. Live pagination test with 12+ records across multiple modules -> page 1 MUST have exactly 10 rows
        for i in range(12):
            Region.objects.create(name=f"منطقة ترقيم {i}", is_active=True)
            Sector.objects.create(name=f"قطاع ترقيم {i}", is_active=True)
            Partnership.objects.create(
                name=f"شركة ترقيم {i}",
                representative=f"ممثل {i}",
                phone=f"+9665000022{i:02d}",
                email=f"page_co_{i}@makken.test",
                entity=self.entity,
                scope="local",
                development_state_id=DevelopmentState.WILLINGNESS,
                financial_capacity=Decimal("10000.00"),
                is_active=True,
            )
            Need.objects.create(
                title=f"حاجة ترقيم {i}",
                sector=self.sector,
                specialization=self.spec,
                program=self.program,
                program_name=self.program.name,
                program_category=self.program.get_category_display(),
                training_type="تدريبي",
                description="وصف.",
                duration=30,
                duration_unit="day",
                duration_days=30,
                source="مصدر",
                beneficiaries=10,
                total_cost=Decimal("5000.00"),
                requested_support=Decimal("5000.00"),
                observed_on="2026-11-01",
                created_by=self.admin,
                is_active=True,
            )

        live_pages = [
            ("regions:index", "page_obj"),
            ("sectors:index", "page_obj"),
            ("partnerships:all_index", "page_obj"),
            ("partnerships:willingness_index", "page_obj"),
            ("market_needs:index", "page_obj"),
            ("access_control:index", "page_obj"),
            ("program_execution:index", "page_obj"),
            ("service_providers:index", "page_obj"),
            ("makken_mail:work_index", "rows"),
        ]
        for route_name, ctx_key in live_pages:
            with self.subTest(paginated_route=route_name):
                res = self.client.get(reverse(route_name))
                self.assertEqual(res.status_code, 200)
                page_obj = res.context[ctx_key]
                self.assertEqual(page_obj.paginator.per_page, 10, f"{route_name} per_page was {page_obj.paginator.per_page}, expected 10")
                if page_obj.paginator.count > 10:
                    self.assertEqual(len(page_obj.object_list), 10, f"{route_name} page 1 should have 10 rows")
                    res_p2 = self.client.get(reverse(route_name), {"page": "2"})
                    self.assertEqual(res_p2.status_code, 200)
                    self.assertGreaterEqual(len(res_p2.context[ctx_key].object_list), 1)
