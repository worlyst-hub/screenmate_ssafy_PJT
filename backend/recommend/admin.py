from django.contrib import admin

from .models import ActionLog, UserInterest


@admin.register(ActionLog)
class ActionLogAdmin(admin.ModelAdmin):
    list_display = ("id", "user", "domain", "function_type", "topic", "was_recommended", "clicked_at")
    list_filter = ("function_type", "topic", "was_recommended")


@admin.register(UserInterest)
class UserInterestAdmin(admin.ModelAdmin):
    list_display = ("user", "mode", "updated_at", "auto_checked_at")
    list_filter = ("mode",)
