# Task 3 验收卡 · 双令牌刷新（模块 4）

> 完成顺序建议：先跑证据链（体感在前），后答三问两费曼。
> 全部用自己的话，答不出就说"卡在某点"。
> **前置**：等 Actions 两笔单（2968810 + 1830b9d）跑完 success 再开工——
> 这次上线后**你手里的所有旧票全部作废**（type 校验上线，载荷结构变了），必须重新登录。

## 一、证据链（🧑‍💻 全程亲手，Mac 终端，六段截图）

```bash
# 0. 登录拿【双票】：这次两张都要存（ACCESS 短票 2h / REFRESH 长票 7d）
curl -s -X POST http://192.168.252.2/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"20261130@qq.com","password":"rehearsal123"}' > /tmp/tokens.json
ACCESS=$(python3 -c "import json;print(json.load(open('/tmp/tokens.json'))['accessToken'])")
REFRESH=$(python3 -c "import json;print(json.load(open('/tmp/tokens.json'))['refreshToken'])")
echo "${#ACCESS} / ${#REFRESH}"   # 自检：两个都应是 200 上下的长度

# 1. 【换票】拿 7 天长票换一对新票（注意：这是 JSON 请求体，不是 multipart）
curl -s -X POST http://192.168.252.2/api/auth/refresh \
  -H "Content-Type: application/json" \
  -d "{\"refreshToken\":\"$REFRESH\"}" > /tmp/new-tokens.json
cat /tmp/new-tokens.json
# 预期：{"accessToken":"eyJ...","refreshToken":"eyJ..."} —— 一对全新的票

# 2. 【轮换实证】新旧 refreshToken 对比：肉眼可比（中段 iat 时间戳不同）。
#    把新票存下来，后面用新的：
NEW_ACCESS=$(python3 -c "import json;print(json.load(open('/tmp/new-tokens.json'))['accessToken'])")
NEW_REFRESH=$(python3 -c "import json;print(json.load(open('/tmp/new-tokens.json'))['refreshToken'])")

# 3. 【新票上岗】用换来的新 ACCESS 打业务接口 → 正常放行
curl -s "http://192.168.252.2/api/prompts" -H "Authorization: Bearer $NEW_ACCESS" | head -c 120
# 预期：你的提示词列表 JSON（200）

# 4. 【混用攻击·正方向】拿 7 天长票冒充访问票打业务接口 → 拒！
curl -si "http://192.168.252.2/api/prompts" -H "Authorization: Bearer $REFRESH" | head -3
# 预期：HTTP/1.1 401 —— 这就是 type 校验堵住的"万能钥匙"漏洞

# 5. 【混用攻击·反方向】拿 2 小时短票去刷新端点充数 → 拒！
curl -s -X POST http://192.168.252.2/api/auth/refresh \
  -H "Content-Type: application/json" \
  -d "{\"refreshToken\":\"$ACCESS\"}"
# 预期：{"message":"这不是刷新令牌",...,"statusCode":401}

# 6. 【假票攻击】把长票改一个字符（破坏签名）再去换票 → 拒！
BROKEN="${REFRESH:0:-1}X"   # 砍掉最后一个字符换成 X
curl -s -X POST http://192.168.252.2/api/auth/refresh \
  -H "Content-Type: application/json" \
  -d "{\"refreshToken\":\"$BROKEN\"}"
# 预期：{"message":"登录已过期，请重新登录",...,"statusCode":401}
```

- [ ✅ ] 段1：双票到手（两个长度都正常）
- [ ✅ ] 段2：refresh 换出一对新票（轮换：新旧肉眼不同）
- [ ✅ ] 段3：新 ACCESS 打业务接口放行
- [ ✅ ] 段4：长票冒充访问票 → 401（正方向混用被堵）
- [ ✅ ] 段5：短票冒充刷新票 → 401"这不是刷新令牌"（反方向被堵）
- [ ✅ ] 段6：改字符假票 → 401（签名验出来不对）

## 二、验收三问

**Q1**：同一个密钥签两种票，不加 `type` 声明的话，漏洞的具体链路是什么？（两个方向都说：长票→业务接口会怎样？短票→refresh 端点会怎样？）

（你的答案）验签通过了，但通过的签名有两种可能（长票和短票），而两种票的使用规则
    不一致，所以必须验证是什么票（type）。验签管"是不是我家发的"，
    type 管"是不是这种票该走的门"。

**Q2**：refresh 的三道门是"验签 → 验类型 → 验人还在"。只验签不查库的话，会漏掉什么场景？

（你的答案）查的是 users 表，看的是这个人还存在吗。不查库的话，被销号的用户
    他的旧票还能换票续命。

**Q3**：v1 轮换的诚实代价是"旧刷新票撤不回"（JWT 无状态、没有黑名单）。要"立刻作废某人的所有票"，你有什么思路？说个方向就行（提示：票是自证身份的——想让旧票失效，就得给验证加一个"票之外的依据"）。

（你的答案）在 users 表加一列 version（票的版本号），签票时把它写进载荷，
    验票时和库里的比对；想踢人时把版本号更改，此人所有旧票当场作废。

## 三、费曼两题

**费曼 1**：完整走一遍"access 票过期 → 用 refresh 换新 → 继续用"的流程，数据在各组件间怎么流动？哪几步碰了数据库？（提示：JWT 的招牌就是"自证身份"——大部分环节一张表都不用碰）

（你的答案）三道门是验签名→验type→查人。刷新全流程认证碰库 1 次（门3），
      新票打业务接口认证碰库 0 次——这就是 JWT 自证身份的卖点。

**费曼 2**：2 小时短票 + 7 天长票这个组合，安全性和用户体验各赚到了什么？（提示：想想 access 票泄露的损失窗口 vs 每两小时让用户重新打一次密码的抓狂）

（你的答案）安全赚在短票泄露最多用 2 小时就自然死亡；体验赚在长票让用户
      7 天不用重打密码，短票过期后前端拿长票自动换新，用户全程无感。

---

## 交卷方式

六段截图贴进聊天 + 答案写进本文件，说"交卷了"。
