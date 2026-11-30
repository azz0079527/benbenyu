# 阿里云短信接入

已配置签名：东阳笨笨鱼；模板：SMS_260695009；变量：code。模板中的「仅数字」作为变量格式约束，发送 JSON 为 {"code":"六位数字"}。

实际应用目录：D:\电商\APP\chatGPT\shiguang-studio

在该目录的 .env 文件中填写：

```
ALIYUN_ACCESS_KEY_ID=你的专用RAM用户AccessKey ID
ALIYUN_ACCESS_KEY_SECRET=对应的AccessKey Secret
```

固定配置已写入：AUTH_SMS_PROVIDER=aliyun、ALIYUN_SMS_SIGN_NAME=东阳笨笨鱼、ALIYUN_SMS_TEMPLATE_CODE=SMS_260695009、ALIYUN_SMS_CODE_VARIABLE=code。

到阿里云控制台的 RAM 访问控制创建专用用户，并为短信 SendSms 授予最小必要权限。不要使用主账号 AccessKey，不要把 Secret 发到聊天、前端或 Git。临时凭证可额外配置 ALIYUN_SECURITY_TOKEN。

保存后重启服务生效。用自己的手机号在注册页点击获取验证码，检查实际收到的短信；如果失败查看阿里云控制台发送记录、签名模板关联、RAM 权限与余额。不要把验证码或凭证加入日志。

当前已完成无真实发送的接口签名、参数、业务失败处理与注册验证测试，尚未验证真实送达。
