"""Authorization uses the verified operation from existing signed confirmations."""
import importlib
import json
from functools import wraps
from django.apps import apps
from django.core import signing
from django.core.exceptions import PermissionDenied
from django.http import JsonResponse
from django.shortcuts import redirect, render
from django.urls import resolve
from accounts.security import add_login_headers
from .policy import for_request, require, require_superuser
from .registry import DEFINITIONS, SETTINGS_MODULES

MODELS={'levels':'levels.Level','regions':'regions.Region','entities':'entities.Entity','specializations':'specializations.Specialization','sectors':'sectors.Sector','expense_items':'expense_items.ExpenseItem','agreement_clauses':'agreement_clauses.AgreementClause','training_programs':'training_programs.TrainingProgram','sponsorship_shapes':'sponsorship_shapes.SponsorshipShape','partnerships':'partnerships.Partnership','market_needs':'market_needs.Need','service_providers':'service_providers.ServiceProvider'}


def denied(request, message='لا تملك صلاحية الوصول إلى هذه الصفحة أو تنفيذ هذه العملية.'):
    if request.headers.get('X-Requested-With')=='XMLHttpRequest' or 'application/json' in request.headers.get('Accept',''):
        return add_login_headers(JsonResponse({'error':message},status=403))
    name=request.user.get_short_name() or request.user.get_username() if request.user.is_authenticated else ''
    return add_login_headers(render(request,'access_control/denied.html',{'page_heading':'الوصول غير مسموح','display_name':name,'avatar_initial':name[:1],'denied_message':message},status=403))


def _status_permission(module, item_id, value, creating=False):
    if value not in ('1','0',True,False):
        return []  # The existing form will reject the invalid value.
    active=value is True or value=='1'
    if creating:
        return ['change_status'] if not active else []
    item=apps.get_model(MODELS[module])._base_manager.filter(pk=item_id).only('is_active').first()
    return ['change_status'] if item and item.is_active!=active else []


def _details_permissions(module,item_id,data):
    if module not in {'partnerships','service_providers'}:
        return []
    from partnerships.forms import offering_data
    from service_providers.forms import coverage_data
    item=apps.get_model(MODELS[module]).objects.filter(pk=item_id).first() if item_id else None
    key='offerings' if module=='partnerships' else 'coverage'
    old=offering_data(item) if module=='partnerships' else coverage_data(item)
    raw=data.get(key,'[]')
    try:rows=json.loads(raw) if isinstance(raw,str) else raw
    except (ValueError,TypeError):return []
    if not isinstance(rows,list) or any(not isinstance(row,dict) for row in rows):return []
    needed=[]
    if len(rows)<len(old):needed.append('delete')
    # Status of owned rows is also a separate permission. New rows default active.
    if any(type(row.get('is_active')) is bool and row['is_active']!=(old[index]['is_active'] if index<len(old) else True) for index,row in enumerate(rows)):
        needed.append('change_status')
    return needed


def requested_operations(request,module,view,kwargs):
    if module in {'approved_programs', 'provider_assignments'}:
        if request.method in {'GET', 'HEAD'}:
            return ['view']
        if request.method != 'POST' or module != 'provider_assignments':
            raise PermissionDenied
        from market_needs.execution_views import mutation_permissions
        return ['view', *mutation_permissions(request, kwargs.get('pk'))]
    name=request.resolver_match.url_name
    if module == 'work_assignments':
        if name == 'work_create':
            return ['view', 'create']
        if name == 'work_edit':
            return ['view', 'edit']
        if name in {'work_targets', 'work_stats'} and request.method in {'GET', 'HEAD'}:
            return ['view']
        raise PermissionDenied
    if module == 'flex_analytics':
        if request.method in {'GET', 'HEAD'}:
            return ['view']
        if name in {'api_query', 'api_batch_query', 'api_drilldown', 'api_export'}:
            return ['view']
        if name == 'api_dashboards' and request.method == 'POST':
            return ['view', 'create']
        if name == 'api_dashboard_detail':
            if request.method == 'DELETE':
                return ['view', 'delete']
            if request.method == 'POST':
                return ['view', 'edit']
        if name in {'api_dashboard_action', 'api_revisions', 'api_shares'}:
            return ['view', 'edit']
        raise PermissionDenied
    if module in {'home', 'partnerships_all', 'agreement_inquiries', 'partnership_achievement'}:
        if request.method in {'GET', 'HEAD'}:
            return ['view']
        raise PermissionDenied
    if module == 'sponsor_requests' and name in {'sponsor_requests', 'sponsor_request_attachment_download'}:
        if request.method in {'GET', 'HEAD'}:
            return ['view']
        raise PermissionDenied
    if module == 'sponsor_requests' and name == 'sponsor_request_review':
        if request.method in {'GET', 'HEAD'}:
            return ['view']
        if request.method == 'POST' and request.POST.get('operation') in {'approve', 'reject'}:
            return ['view', 'edit']
        raise PermissionDenied
    if module == 'partnerships' and name == 'agreement_details':
        if request.method in {'GET', 'HEAD'}:
            return ['view', 'edit'] if request.GET.get('edit') == '1' else ['view']
        if request.method == 'POST' and request.POST.get('operation') in {'save_details', 'renew'}:
            return ['view', 'edit']
        raise PermissionDenied
    if (module == 'agreement_classifications' and name == 'classifications') or (module == 'departments' and name == 'departments') or (module == 'partnership_types' and name == 'partnership_types'):
        if request.method in {'GET', 'HEAD'}:
            edit = request.GET.get('edit')
            return ['view', 'create' if edit == 'new' else 'edit'] if edit else ['view']
        operation = {'add': 'create', 'edit': 'edit', 'toggle': 'change_status', 'delete': 'delete'}.get(request.POST.get('operation'))
        if request.method == 'POST' and operation:
            return ['view', operation]
        raise PermissionDenied
    if module == 'agreement_clauses' and name == 'references':
        if request.method in {'GET', 'HEAD'}:
            edit = request.GET.get('edit')
            return ['view', 'create' if edit == 'new' else 'edit'] if edit else ['view']
        operation = {'add': 'create', 'edit': 'edit', 'toggle': 'change_status', 'delete': 'delete'}.get(request.POST.get('operation'))
        if request.method == 'POST' and operation:
            return ['view', operation]
        raise PermissionDenied
    if module == 'partnerships' and name == 'clause_evidence_download':
        if request.method in {'GET', 'HEAD'}:
            return ['view']
        raise PermissionDenied
    if module == 'partnerships' and name == 'clauses_progress':
        if request.method in {'GET', 'HEAD', 'POST'}:
            return ['view', 'clauses_progress']
        raise PermissionDenied
    if module == 'partnerships' and name == 'work_edit':
        if request.method in {'GET', 'HEAD'}:
            return ['view']
        if request.method == 'POST':
            return ['view', 'edit']
        raise PermissionDenied
    if module == 'partnerships' and name in {'clauses', 'agreement'}:
        if request.method in {'GET', 'HEAD'}:
            return ['view']
        operation = request.POST.get('operation')
        needed = {'add_clauses': 'edit', 'update_clause': 'edit', 'remove_clause': 'delete',
                  'create_agreement': 'create', 'rename_agreement': 'edit'}.get(operation)
        if name == 'agreement' and operation in {'add_followup', 'save_followup_teams'}:
            needed = 'edit'
        if request.method != 'POST' or not needed:
            raise PermissionDenied
        return ['view', needed]
    if request.method in {'GET','HEAD'}:
        if name in {'download','attachment_download','agreement_evidence_download'}:return ['view','export']
        if name in {'create','create_willingness'}:return ['view','create']
        if name=='edit':return ['view','edit']
        if name=='followup':
            operation=request.GET.get('operation','')
            if operation in {'approve','reject'}:return ['view','edit','change_status']
            if operation in {'notes','allocate'}:return ['view','edit']
            if operation not in {'','details'}:raise PermissionDenied
        edit=request.GET.get('edit')
        if edit:return ['view','create' if edit=='new' else 'edit']
        return ['view']
    if request.method!='POST':raise PermissionDenied
    implementation=importlib.import_module(view.__module__)
    post=request.POST
    if module in SETTINGS_MODULES:
        action=post.get('action')
        if action not in {'preview','confirm'}:raise PermissionDenied
        payload=implementation._load(post.get('snapshot' if action=='preview' else 'token'),request.user,implementation.SNAPSHOT_SALT if action=='preview' else implementation.CONFIRM_SALT)
        operation=payload['operation'];needed=['view',{'add':'create','edit':'edit','toggle':'change_status','delete':'delete'}[operation]]
        if operation in {'add','edit'}:
            needed+=_status_permission(module,payload.get('id'),post.get('is_active') if action=='preview' else payload.get('is_active'),operation=='add')
        return needed
    if module=='care_states':return ['view','edit']
    if module=='partnerships':
        action=post.get('action')
        if name == 'create_willingness' and action == 'create_willingness':
            implementation._load(post.get('snapshot'), request.user, 'editor')
            return ['view', 'create', *_status_permission(module, None, post.get('is_active'), True), *_details_permissions(module, None, post)]
        if action not in {'preview','confirm'}:raise PermissionDenied
        if name in {'create','create_willingness','edit'}:
            is_create = name in {'create','create_willingness'}
            payload=implementation._load(post.get('snapshot' if action=='preview' else 'token'),request.user,'editor' if action=='preview' else 'save')
            data=post if action=='preview' else payload.get('data',{})
            return ['view','create' if is_create else 'edit',*_status_permission(module,kwargs.get('pk'),data.get('is_active'),is_create),*_details_permissions(module,kwargs.get('pk'),data)]
        payload=implementation._load(post.get('token'),request.user,'row' if action=='preview' else 'row-confirm')
        return ['view',{'toggle':'change_status','delete':'delete','advance':'change_status'}[payload['operation']]]
    if module=='service_providers':
        action=post.get('action')
        if action not in {'preview','confirm'}:raise PermissionDenied
        if name=='partner_agreement':
            return ['view','edit']
        if name in {'create','edit'}:
            payload=implementation.load(post.get('snapshot' if action=='preview' else 'token'),request.user,'editor' if action=='preview' else 'save')
            data=post if action=='preview' else payload.get('data',{})
            return ['view','create' if name=='create' else 'edit',*_status_permission(module,kwargs.get('pk'),data.get('is_active'),name=='create'),*_details_permissions(module,kwargs.get('pk'),data)]
        payload=implementation.load(post.get('token'),request.user,'row' if action=='preview' else 'row-confirm')
        operation=post.get('operation') if action=='preview' else payload.get('row_operation')
        return ['view',{'toggle':'change_status','delete':'delete'}[operation]]
    if module=='market_needs':
        pk=kwargs.get('pk')
        if name=='index':
            raw=post.get('card','');pk=int(raw) if raw.isascii() and raw.isdigit() else None
            payload=implementation.load_token(request,pk,{'toggle','delete'})
            return ['view',{'toggle':'change_status','delete':'delete'}[payload['operation']]]
        if name in {'create','edit'}:
            implementation.load_token(request,pk,{'save'})
            return ['view','create' if name=='create' else 'edit',*_status_permission(module,pk,post.get('is_active'),name=='create')]
        payload=implementation.load_token(request,pk,{'add','notes','approve','reject','allocate','approve_org','reject_org'})
        return ['view',*({'add':['create'],'notes':['edit'],'approve':['edit','change_status'],'reject':['edit','change_status'],'allocate':['edit'],'approve_org':['edit','change_status'],'reject_org':['edit','change_status']}[payload['operation']])]
    raise PermissionDenied


def module_view(module):
    if module not in DEFINITIONS:raise ValueError('Unknown protected module')
    def decorate(view):
        @wraps(view)
        def wrapped(request,*args,**kwargs):
            if not request.user.is_authenticated:
                from django.contrib.auth.views import redirect_to_login
                return redirect_to_login(request.get_full_path(),login_url='accounts:login')
            policy=for_request(request)
            if not policy.active:return denied(request)
            if policy.superuser:
                from .regions import guard_request
                guard_request(request, module, kwargs)
                return view(request,*args,**kwargs)
            if module == 'partnerships' and request.resolver_match and request.resolver_match.url_name in {'edit', 'clauses_progress', 'clause_evidence_download'} and kwargs.get('pk'):
                from partnerships.access import is_assigned_partnership_employee
                if is_assigned_partnership_employee(request.user, kwargs['pk']):
                    uname = request.resolver_match.url_name
                    if request.method in {'GET', 'HEAD'} or (uname == 'clauses_progress' and request.method == 'POST'):
                        return view(request, *args, **kwargs)
            try:
                if not policy.can(module):raise PermissionDenied
                if request.method not in {'GET','HEAD'} and not any(policy.can(module,op) for op in DEFINITIONS[module].operations if op!='view'):
                    raise PermissionDenied
                needed = requested_operations(request,module,view,kwargs)
                # MAKKEN FORMAT EXPORT OPERATION CHECK
                if request.method in {'GET', 'HEAD'} and '_mk_export' in request.GET:
                    from .exports import export_operation
                    needed = [*needed, export_operation(request.GET.get('_mk_export'))]
                for operation in needed:
                    if not policy.can(module,operation):raise PermissionDenied
            except (PermissionDenied,signing.BadSignature,KeyError,ValueError,TypeError):
                return denied(request)
            from .regions import guard_request, regional_transaction
            try:
                if request.method == 'POST':
                    with regional_transaction(request.user) as region_policy:
                        # Revocations apply to confirmations already open in a tab.
                        require(region_policy.user, module, *needed)
                        guard_request(request, module, kwargs)
                        return view(request,*args,**kwargs)
                guard_request(request, module, kwargs)
                return view(request,*args,**kwargs)
            except PermissionDenied as error:
                return denied(request, str(error) or 'العملية خارج نطاق صلاحياتك.')
        wrapped._access_module=module
        return wrapped
    return decorate


def superuser_view(view):
    @wraps(view)
    def wrapped(request,*args,**kwargs):
        if not request.user.is_authenticated:
            from django.contrib.auth.views import redirect_to_login
            return redirect_to_login(request.get_full_path(),login_url='accounts:login')
        try:require_superuser(request.user)
        except PermissionDenied:return denied(request,'إدارة المستخدمين والصلاحيات متاحة لمدير النظام الأعلى فقط.')
        return view(request,*args,**kwargs)
    wrapped._access_superuser=True
    return wrapped


def service_operation(module,operation):
    """An additional guard at public business-service entry points."""
    import inspect
    def decorate(function):
        signature=inspect.signature(function)
        @wraps(function)
        def wrapped(*args,**kwargs):
            bound=signature.bind(*args,**kwargs);bound.apply_defaults();values=bound.arguments
            user=values.get('actor') or values.get('user');needed=[]
            if operation in {'save_need','save_provider','save'}:
                payload=values.get('payload',{})
                pk=values.get('pk') or payload.get('id')
                data=values.get('data') or payload.get('data',{})
                needed=['create' if not pk else 'edit',*_status_permission(module,pk,data.get('is_active'),not pk),*_details_permissions(module,pk,data)]
            elif operation in {'card_action','row_action'}:
                action=values.get('operation') or values.get('payload',{}).get('operation')
                if action not in {'toggle','delete'}:raise PermissionDenied
                needed=[{'toggle':'change_status','delete':'delete'}[action]]
            elif operation=='add_candidates':needed=['create']
            elif operation=='followup':
                action=values.get('operation')
                if action not in {'notes','approve','edit_approve','reject','allocate'}:raise PermissionDenied
                needed=['edit',*(['change_status'] if action in {'approve','reject'} else [])]
            else:raise PermissionDenied
            from .regions import regional_transaction, guard_service
            with regional_transaction(user) as region_policy:
                require(region_policy.user,module,'view',*needed)
                guard_service(module, operation, values, region_policy)
                return function(*args,**kwargs)
        return wrapped
    return decorate
