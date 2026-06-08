from django.urls import path

from . import views

urlpatterns = [
    path("retailers/search/", views.search_retailers, name="retailer-search"),
]
