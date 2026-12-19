from django.contrib import admin

from .models import Comment, Post, PostLike

admin.site.register([Post, Comment, PostLike])
