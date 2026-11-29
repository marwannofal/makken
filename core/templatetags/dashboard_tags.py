from decimal import Decimal, InvalidOperation
from django import template
from core.dashboard_data import money

register=template.Library()


@register.filter
def dash_money(value):
    return money(value)


@register.filter
def progress_tone(value):
    """Return mk-pct-high (>=50%) or mk-pct-low (<50%) for progress percentages."""
    if value is None or value == '':
        return ''
    try:
        num = Decimal(str(value).replace('%', '').strip())
    except (TypeError, ValueError, InvalidOperation):
        return ''
    return 'mk-pct-high' if num >= Decimal('50') else 'mk-pct-low'


@register.simple_tag(takes_context=True)
def flex_sidebar_title(context):
    default_label = "المؤشرات والتحليلات المرنة"
    try:
        request = context.get("request")
        user = getattr(request, "user", None)
        if not user or not user.is_authenticated:
            return default_label
        from flex_analytics.models import FlexDashboard
        qs = FlexDashboard.objects.filter(owner=user, is_archived=False)
        dash = qs.filter(is_default=True).first() or qs.order_by("-updated_at", "-pk").first()
        if not dash:
            qs_all = FlexDashboard.objects.filter(is_archived=False)
            dash = qs_all.filter(is_default=True).first() or qs_all.order_by("-updated_at", "-pk").first()
        title = (getattr(dash, "title", "") or "").strip()
        return title or default_label
    except Exception:
        return default_label
