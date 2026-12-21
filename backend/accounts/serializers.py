from rest_framework import serializers

from .models import UserSetting


class UserSettingSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserSetting
        exclude = ("id", "user")

    def validate_font_scale(self, value):
        if not 1.0 <= value <= 2.0:
            raise serializers.ValidationError("글자 배율은 1.0부터 2.0까지 설정할 수 있습니다.")
        return value

    def validate_tts_rate(self, value):
        if not 0.5 <= value <= 2.0:
            raise serializers.ValidationError("읽기 속도는 0.5부터 2.0까지 설정할 수 있습니다.")
        return value

    menu_side = serializers.ChoiceField(choices=("left", "right"), required=False)
    default_mode = serializers.ChoiceField(choices=("easy", "badge"), required=False)
    menu_buttons = serializers.ListField(
        child=serializers.ChoiceField(choices=("easy", "summary", "voice", "font", "phone", "disconnect")),
        required=False, max_length=6,
    )

    def validate_menu_buttons(self, value):
        if len(set(value)) != len(value):
            raise serializers.ValidationError("같은 버튼을 두 번 선택할 수 없어요.")
        return value
