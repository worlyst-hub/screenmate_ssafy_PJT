from rest_framework.generics import RetrieveUpdateAPIView

from .serializers import UserSettingSerializer


class UserSettingView(RetrieveUpdateAPIView):
    serializer_class = UserSettingSerializer
    http_method_names = ["get", "put", "head", "options"]

    def get_object(self):
        return self.request.user.setting
