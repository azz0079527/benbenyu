# 顶部线上服务接入

`public/app.js 顶部服务模块` 暴露 `window.ShelfieServices`。本地默认显示活动专区、未读取的积分（—）、签到、会员充值、默认头像，不伪造余额或充值成功状态。

登录完成后，通过 `update({ points, checkedIn, account: { name, avatarUrl }, activity: { label }, inviteBadge })` 填充服务端数据。活动名称和邀请角标可配置；没有真实活动时保持“活动专区”。

通过 `connect(async action => { ... })` 接入实际路由、弹窗或后端请求。action 为 `activity`、`invite`、`support`、`points`、`checkin`、`membership`、`account`。处理函数可返回上述数据的部分更新；未接入时仅提示上线后开放，并发出 `document` 事件 `shelfie:service-request`，detail 为 `{ action }`。

示例：
```js
ShelfieServices.update(await accountApi.getHeader());
ShelfieServices.connect(async action => {
  if (action === 'checkin') {
    await accountApi.checkIn();
    return accountApi.getHeader();
  }
  await openAccountService(action);
});
```

账号 API、鉴权、支付跳转由上线系统提供，此次不添加空壳 HTTP 接口。签到须由服务端保证幂等，积分和会员权限必须由服务端校验；支付只能在服务端确认后刷新余额。处理期间同一入口阻止重复提交，失败保留原数据。头像仅接受 HTTP(S) 地址，字符串均经 HTML 转义。

