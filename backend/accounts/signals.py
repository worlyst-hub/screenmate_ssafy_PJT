from django.db.models.signals import post_save
from django.dispatch import receiver

from .models import User, UserSetting


@receiver(post_save, sender=User)
def create_user_setting(sender, instance, created, **kwargs):
    if created:
        UserSetting.objects.create(user=instance)
