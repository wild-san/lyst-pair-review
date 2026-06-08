from django.db import models


class Retailer(models.Model):
    class Type(models.TextChoices):
        MONOBRAND = "monobrand", "Monobrand"
        MULTIBRAND = "multibrand", "Multibrand"

    name = models.CharField(max_length=200)
    type = models.CharField(max_length=20, choices=Type.choices)

    def __str__(self):
        return self.name
