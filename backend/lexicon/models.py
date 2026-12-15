from django.db import models


class EasyTerm(models.Model):
    term = models.CharField(max_length=128, db_index=True)
    alternative = models.CharField(max_length=256)
    variants = models.CharField(max_length=256, blank=True)
    source_row = models.PositiveIntegerField(unique=True)

    class Meta:
        ordering = ["source_row"]
