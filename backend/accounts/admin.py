from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import User, UserSetting


@admin.register(User)
class ScreenMateUserAdmin(UserAdmin):
    fieldsets = UserAdmin.fieldsets + (("ScreenMate", {"fields": ("nickname",)}),)
    add_fieldsets = UserAdmin.add_fieldsets + (("ScreenMate", {"fields": ("nickname",)}),)


admin.site.register(UserSetting)
