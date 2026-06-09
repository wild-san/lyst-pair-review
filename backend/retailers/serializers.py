from rest_framework import serializers

from .models import Retailer


class RetailerSerializer(serializers.ModelSerializer):
    retailerType = serializers.CharField(source="type")

    class Meta:
        model = Retailer
        fields = ["id", "name", "retailerType"]
