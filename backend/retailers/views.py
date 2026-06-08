from rest_framework.decorators import api_view
from rest_framework.response import Response

from .models import Retailer
from .serializers import RetailerSerializer


@api_view(["GET"])
def search_retailers(request):
    query = request.query_params.get("q", "")

    if not query:
        return Response([])

    retailers = Retailer.objects.filter(name__startswith=query)
    serializer = RetailerSerializer(retailers, many=True)
    return Response(serializer.data)
