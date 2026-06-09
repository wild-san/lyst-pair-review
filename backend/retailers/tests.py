import pytest
from rest_framework.test import APIClient

from .models import Retailer


@pytest.mark.django_db
def test_search_returns_a_retailer_for_a_name_prefix():
    Retailer.objects.create(name="Alexander McQueen", type=Retailer.Type.MONOBRAND)
    Retailer.objects.create(name="Liberty London", type=Retailer.Type.MULTIBRAND)

    response = APIClient().get(
        "/api/retailers/search/",
        {"q": "Alex"},
        HTTP_HOST="localhost",
    )

    assert response.status_code == 200
    assert response.json() == [
        {"id": 1, "name": "Alexander McQueen", "retailerType": "monobrand"}
    ]
