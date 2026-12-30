"""Select from local check records. Never include bodies or candidate descriptions in the site."""

import hashlib
import json
import re
import sys
import unicodedata
from collections import Counter
from pathlib import Path

from check import clean, denied, key

HERE = Path(__file__).parent


def rows(name):
    for line in (HERE / name).read_text(encoding="utf8").splitlines():
        if line and not line.startswith("#"):
            yield line.split(" ", 2)


guides = {d: (topic, note) for d, topic, note in rows("guides.txt")}
exclusions = {line[0] for line in rows("exclude.txt")}


def blocked(domain):
    return hashlib.sha256(domain.encode()).hexdigest() in exclusions


themes = {}
tokens = {}
for topic, tag, keys in rows("topics.txt"):
    themes[tag] = topic
    for word in keys.split("|"):
        tokens.setdefault(word.lower(), tag)


def terms(cjk):
    return "|".join(
        re.escape(k)
        for k in sorted(tokens, key=len, reverse=True)
        if k.isascii() != cjk
    )


keywords = re.compile(
    r"(?<![a-z0-9])(?:" + terms(False) + r")(?![a-z0-9])|" + terms(True)
)


def classify(r):
    weights = Counter()
    for field, weight in [
        (r["title"], 10),
        (r["description"], 6),
        (" ".join(r["heads"]), 3),
        (r["body"][:2400], 1),
    ]:
        # Repeated navigation and keyword stuffing shouldn't dominate.
        hits = Counter(tokens[x] for x in keywords.findall(field.lower()))
        for label, n in hits.items():
            weights[label] += weight * min(n, 2)
    return weights


risk = re.compile(
    r"kazino|kasino|vavada|bahis|kasyna|казино|игровые автоматы|онлайн казино|криптоказино|apostas|"
    r"bandar judi|judi bola|judi slot|baccarat|togel|cbet88|สล็อตออนไลน์|สล็อต|カジノ|パチンコ|betting site|"
    r"betting app|online slots|slot online|카지노|博彩|澳门.{0,6}(?:娱乐|赌场)|大发体育|博彩网|开元棋牌|最新网址|全网最低|私服发布|加微信|"
    r"备用网址|全站下载|麻豆传媒|成人片|黄站|韩漫|成人漫画|激情视频|免费看电影|影视大全|高清影视|在线观看.{0,10}(?:最新|免费)|高清电影|电影天堂|无码|国产AV|草榴|"
    r"免费影视|免费视频资源|电影网|免费追剧|午夜福利|体育电竞|直播吧|威廉希尔|送彩金|注册送|小额贷款|配资平台|网盘资源|虚拟币交易|球赛直播|篮球比赛直播|球赛预测|官方体育|"
    r"无插件直播|高清直播|比分直播|官方投注|永久地址|免费红包|发卡平台|破解下载|免费节点|翻墙|梯子推荐|盗版资源|科学上网|免备案|订阅商城|站群|加速器推荐|免费资源分享|在线赌场|"
    r"下载站|导航发布|域名转让|casino|poker online|jackpot|betting|bookmaker|sportsbook|slot\s*(?:gacor|online|"
    r"terpercaya|gampang|dana|88|777|machines?)|situs (?:judi|togel|slot)|togel|slot88|gacor|"
    r"jud[i1] online|bet\d\d|pinjam(an)? online|博彩|赌博|下注|赌场|彩票网|官方体育投注|菠菜网|棋牌官方|真人娱乐|澳门金沙|棋牌下载|外围平台|"
    r"大发体育|老虎机|开户送|开云体育|telegram.{0,12}客服|私服|代充|发卡网|代刷|破解软件|机场推荐|网赚|VPN推荐|科学上网|翻墙|梯子推荐|成人视频|色情|娱乐城|"
    r"成人影视|女优|裸聊|国产自拍|情色|约炮|裸照|黄网|91视频|成人向|成人内容|性爱|吃瓜网|迷药|nsfw|porn(?:o|hub|ograph)?|hentai|onlyfans|"
    r"adult (?:content|entertainment|video|site|chat)|age verification|camgirls|erotic|"
    r"explicit content|escort services|\b(?:nude|nudity|sexual|sex|xxx|blowjob|milf|fetish|erotica|"
    r"cocaine|cannabis|marijuana|viagra|levitra|cialis|fuck|fucking|shit|nudes|rape|suicide|anorexia|"
    r"nsfl|swastika)\b|18\+ (?:only|content)|not safe for work|over 18 years|"
    r"terms of use.{0,10}adult|replica watches|buy followers|buy now pay later|loan approval|"
    r"payday loan|pharmacy online|buy [\w ]{1,22} without prescription|invest now|binary options|"
    r"forex trading|trading signals|bet365|airdrop|crypto exchange|web3 wallet|"
    r"connect (?:your )?wallet|seed phrase|mint nft|guaranteed returns|bypass (?:the )?paywall|"
    r"unlock premium|free robux|cracked software|torrent downloads|movies free online|"
    r"free movie streaming|download movies|pirated|warez|ransomware builder|keylogger|phishing kit|"
    r"doxxing|steal passwords|malware download|dumps shop|buy verified|spam service",
    re.IGNORECASE,
)
dead = re.compile(
    r"taking a break|site has closed|this blog has moved|has shut down|has been retired|"
    r"is now closed|已停止服务|将于.{0,20}停止服务|welcome to your new|update your browser|"
    r"your connection is not private|无法提供服务|正在跳转|网页不存在|正在加载中|您的请求|您访问的页面|安全检测|域名.{0,8}出售|站点已过期|暂停运营|"
    r"网站搬家|已迁移到|抱歉.{0,12}页面|this website is for sale|domain.{0,50}(?:buy now|domain is for sale)|"
    r"parking page|sale.{0,10}domain|domain (?:is |name )?(?:available|for sale|expired|has expired|"
    r"may be for sale|is for sale|has been suspended|parking|is parked)|buy (?:this |the )?domain|"
    r"domain.{0,18}is pending|registered at namecheap|this (domain|site) (?:is (?:parked|suspended|"
    r"no longer|coming soon)|has (?:expired|moved|been (?:suspended|disabled|archived|removed|"
    r"seized)))|inquire (?:about|on) this domain|parked free|godaddy domains|sedo domain|"
    r"buy now.{0,14}make offer|make an offer.{0,20}domain|hugedomains|namebright|bodis.com|"
    r"parkingcrew|afternic|dan.com.{0,28}domain|域名出售|域名已过期|域名停放|该域名|出售此域名|网站维护中|網站維護|未备案|备案中|网站已关闭|"
    r"禁止访问|暂停访问|网站已过期|已停止运营|网站建设中|无法访问|站点不存在|没有找到站点|该网站暂时|该页面不存在|站点已暂停|安全检查中|人机验证|访问验证|安全验证|域名未绑定|"
    r"恭喜.{0,10}站点创建成功|访问被拒|防火墙拦截|系统默认首页|account suspended|page not found|page doesn't exist|"
    r"does not exist here|nothing (?:to see )?here yet|under construction|service unavailable|"
    r"site not found|site is no longer|site can.t be reached|site has moved|this (?:app|service|"
    r"project|website) (?:is no longer|has been (?:shut|discontinued|retired)|has shut)|"
    r"has been sunset|no longer available|has shut down|shutting down|nginx test page|"
    r"apache2 (?:ubuntu|debian) default|welcome to nginx|default web site page|access (?:denied|"
    r"blocked)|forbidden request|could not be found|just a moment|enable cookies to continue|"
    r"security check|temporarily unavailable|cloudflare ray|verify (?:that )?you.re human|"
    r"verify you are (?:a )?human|bot verification|verifying you|checking your browser|"
    r"please wait while|request blocked|are you a robot|captcha challenge|"
    r"sorry, you have been blocked|attention required|ddos protection|unusual traffic|"
    r"this deployment|deployment not found|server error|bad gateway|temporarily closed|"
    r"here.s how to get started with|your site is live|sign in to (?:continue|view|access)|"
    r"login (?:is )?required|please log in to (?:continue|access)|subscriber.only|"
    r"this blog is private|this site is private|site is password protected|private site|join (?:our |"
    r"the )?waitlist|request early access|join the waiting list|join the wait list|还在建设|即将上线",
    re.IGNORECASE,
)
generic = re.compile(
    r"^(?:\W*(?:40[01349]|50[0234]|error|denied|forbidden|suspended|not found|blocked|security|login|"
    r"sign[\s-]?in|sign[\s-]?up|please wait|welcome to (?:iis|apache|openresty)|loading|redirecting|"
    r"coming soon|即将上线|未找到|登录|暂停服务)\b|(?:index(?:.html)?|about|welcome|home(?:page)?|blog|posts|"
    r"articles|archives|blog posts|notes|page|untitled|projects|new tab|react app|my (?:site|blog|"
    r"website)|个人博客|首页|主页|博客|个人主页|无标题|网站首页|just another wordpress site|my hugo site|hugo|my site|"
    r"hexo|vite \+ react|astro|wordpress|test|hello world|[.-]+)\W*$)",
    re.IGNORECASE,
)
avoid = re.compile(
    r"\b(?:adult|weed|dating|bitcoin|blockchain|cryptocurrency|defi|web3|vpn|sex|porn|roulette|"
    r"casino|breach|malware|bypass|exploits?|hacking|pentesting|pentest|cracks?|crackdown|pills|"
    r"levitra|drugs|dispensary|gummies|coupons|coupon codes|gambling|bets|gamble|bet|loans?|nft|"
    r"poker|make money|hacked|buy cheap|casino|viagra|bitcoin|crypto|trading|stock market|airdrop|"
    r"forex|wallet|gamble|chatroulette|xxx|tiktok downloader|onlyfans|piracy|jailbreak|weight loss|"
    r"seo agency|agency in|proxy list|torrents?|bypass|paywall|unblocked|unblocker|dark web|cracked|"
    r"tinder|leaked|camgirls)\b|代理服务|站群|破解版|翻墙|加速器|炒股|币圈|比特币|外汇|股票推荐|网贷|证券|成人|算命|减肥药|科学上网|翻墙|聚合影视|"
    r"域名交易|黑客|渗透测试|免费电影|影视大全|资源站|云盘资源|网盘资源|工具下载|免费节点|最新网址|福利姬|破解版|提供.{0,6}服务的公司|优惠码|白菜价|购买域名",
    re.IGNORECASE,
)
noise = re.compile(
    r"\b(?:pricing|enterprise|customers|demo|start free trial|free trial|get started for free|"
    r"per month|request a demo|book (?:a )?(?:demo|call)|start your free|sign up for free|"
    r"talk to sales|contact sales|monthly plan|plans & pricing|check out our plans|customer stories|"
    r"our services|hire us|subscription plans|request a quote|money.back guarantee|trusted by|"
    r"try for free|shopping cart|add to cart|free shipping|new arrivals|shop now)\b|免费试用|立即购买|限时特惠|"
    r"产品报价|立即咨询|售前咨询|联系我们.{0,8}解决方案|加入购物车",
    re.IGNORECASE,
)
shape = re.compile(
    r"\b(?:blog|posts?|archive[s]?|essays?|thoughts|writing|written by|articles?|portfolio|projects?|"
    r"read more|weblog|about me|diary|permalink|published|journal|rss|older posts|tags|i am|my name|"
    r"i.m|my work)\b|博客|文章|最近更新|标签|归档|个人网站|随笔|阅读更多|个人主页|发表于|日记|阅读原文|笔记",
    re.IGNORECASE,
)


languages = {
    "zh": "中文", "en": "英文", "ja": "日文", "de": "德文", "ko": "韩文",
    "fr": "法文", "es": "西班牙文", "pt": "葡萄牙文", "ru": "俄文",
}


def primary_code(tag):
    return re.split("[-_]", tag.lower().strip())[0]


def language(r):
    # These pages have sparse text or misleading document language attributes.
    domain = key(r["url"])
    if domain in ("nipponcolors.com", "seaside-station.com"):
        return "日文"
    if domain == "conservethesound.de":
        return "德文"
    if domain in (
        "imaginary.github.io",
        "concord.org",
        "kuku-kube.com",
        "nandgame.com",
        "zoomquilt.org",
    ):
        return "英文"
    if domain in (
        "leoku.dev",
        "chvin.github.io",
        "compumuseum.com",
        "everydaylab.co",
        "defiabell.com",
    ):
        return "中文"
    sample = r["title"] + " " + r["description"] + " " + r["body"][:1500]
    code = primary_code(r["lang"])
    kana = len(re.findall("[ぁ-ヿ]", sample))
    hangul = len(re.findall("[가-힣]", sample))
    han = len(re.findall("[一-鿿]", sample))
    if (code == "ja" and kana) or kana > max(12, len(sample) * 0.05):
        return "日文"
    if (code == "ko" and hangul) or hangul > max(12, len(sample) * 0.05):
        return "韩文"
    if han > max(16, len(sample) * 0.16) and kana + hangul < 12:
        return "中文"
    if code in languages and code not in ("zh", "en"):
        return languages[code]
    if han > max(12, len(sample) * 0.075) or (code == "zh" and han):
        return "中文"
    if (
        code == "en"
        or code in ("", "us")
        and len(
            re.findall(
                r"\b(the|for|in|of|with|you|me|i|is|my|on|by|your|to|and|are|a|an|about)\b",
                sample,
                re.IGNORECASE,
            )
        )
        >= 3
    ):
        return "英文"
    if re.fullmatch("[a-z]{2,3}", code) and code not in ("zh", "und"):
        return "其他"
    return "未标注"


# Look for a contiguous language menu, including footer menus. A mention
# elsewhere on the page or a translated Webshow note isn't a language signal.
menu_codes = {
    "简体中文": "zh", "繁體中文": "zh", "繁体中文": "zh", "中文": "zh", "English": "en",
    "日本語": "ja", "Deutsch": "de", "한국어": "ko", "Français": "fr",
    "Español": "es", "Português": "pt", "Português(BR)": "pt",
    "Português(PT)": "pt", "Русский": "ru",
}
# Other endonyms can occur between supported labels in a long menu.
menu_continuations = set(
    "Italiano Nederlands Català Galego Svenska Norsk Suomi Dansk Polski Česky Čeština "
    "Slovenčina Magyar Română Български Eesti Latviešu Lietuvių Українська Српски Bosanski "
    "Hrvatski Македонски Монгол хэл Ελληνικά Türkçe Azərbaycanca עברית العربية فارسی हिंदी "
    "हिन्दी বাংলা తెలుగు தமிழ் ગુજરાતી සිංහල മലയാളം नेपाली Shqip Հայերեն پښتو اردو Tiếng "
    "Việt ภาษาไทย Bahasa Indonesia Tagalog Yorùbá Afrikaans (Brasil) (Portugal) (España)".split()
)


def language_label(r, primary):
    if primary in ("其他", "未标注"):
        return primary
    codes = {primary_code(tag) for tag in r.get("alternates", [])}
    menu = set()
    for word in re.split(r"[\s·|/]+", r["body"]) + [""]:
        if word in menu_codes:
            menu.add(menu_codes[word])
        elif word not in menu_continuations:
            if len(menu) > 1 and any(languages[code] == primary for code in menu):
                codes.update(menu)
            menu.clear()
    return "、".join([primary] + [
        name for code, name in languages.items() if code in codes and name != primary
    ])


def evaluate(record):
    domain, _original, src, ref, r = record
    if "error" in r:
        return r["error"]
    url = r["url"]
    if blocked(domain) or key(url) != domain or clean(url) != url or domain in denied:
        return "excluded"
    title = unicodedata.normalize("NFC", r["title"]).strip(" |-·\t")
    text = " ".join([title, r["description"], r["body"]])
    if (
        not 2 <= len(title) <= 145
        or not re.search(r"[^\W_]", title)
        or re.search(
            r"[<>�]|\b\S+@\S+\.\S+|https?://|&#\d+;|Ã.|â€|Â·|\\u[0-9a-f]{4}|[\u007f-\u009f]|\$\{|[\u2028\u2029]",
            title,
        )
        or generic.search(title)
    ):
        return "title"
    if re.search(
        r"赛事直播|亚博体育|娱乐城|澳门.{0,8}体育|高额回报|真人.{0,8}游戏|足球直播|篮球直播|NBA直播|比赛直播|英超直播|综合体育|综合平台|九州官网|滚球|滚球盘|数字资产|"
        r"欧易|火币网|虚拟货币|虚拟信用卡|虚拟卡|虚拟币|虚拟钱包|加微信|返佣|网盘资源|群组推荐|群组导航|免实名|代充|买卖账号|代写论文|三级片|毛片|自拍偷拍|赌场|成人视频|酒店偷拍|"
        r"成人网|AV女优|游戏外挂|诈骗网站|娱乐游戏|最新网址|万人在线|体育投注|盛大娱乐|户外直播|全网资源|博彩|体育投注|投注|下注|押注|賭場|運彩|線上博弈|體育直播|棋牌|網路賭|"
        r"色情|AV视频|无码高清|麻將|線上娛樂|真人视讯|牌九|体育平台|开奖结果|火狐体育|九游|尊龙|快三|高赔率|赌博|入口官网|官方正版客户端下载|BUY THIS DOMAIN|"
        r"free.{0,5}spins|adult content|online.?kasino|gacor|888bet|pokerstar|gambling|bookie|VAVADA|"
        r"Buy.{1,3}cialis|payday loans",
        text,
        re.IGNORECASE,
    ):
        return "risk"
    if re.search(
        r"免费内网穿透|群组|报名入口|澳門|网游私服|滚球|直播平台|体育赛事|官方入口|体育直播|虚拟卡|源码站|账号交易|扫码登录|澳门|绿色软件|网站收录|telegram群|网赚|金融|"
        r"域渗透|搜索引擎优化|试用期|火爆招商|免费下载|工具下载|流量变现|优惠券|网贷|贷款|破解|戒赌|热门资源|资源导航|代购|盗版|福利视频|次元资源|中文成人|成人向|体育官方|免验证|"
        r"一键加群|区块链|\b(?:free download|download free|stock trading|gun[ss]?|recipe for|pornography|"
        r"unblocked games|gun shop|pen testing|hackthebox|pwned|phishing|cannabis|exploit|cracking|"
        r"security exploits|bitcoin|tokens for sale|crack|bookie|install now|coming soon|"
        r"just another wordpress site|crypto|slots?|sportsbook|hentai|porn|cybercrime|darknet|"
        r"investing tips|adult entertainment|premium domains|earn money|directory of escorts|"
        r"domain expired|domain for sale|ransomware|fast cash|join waitlist|waitlist|domain parking|"
        r"sign in required|private blog|under construction|loading\.\.\.|redirecting|site suspended|"
        r"coming back soon|download now|the best online casino)\b",
        title,
        re.IGNORECASE,
    ):
        return "risk"
    if (
        dead.search(text[:980])
        or risk.search(url + " " + text)
        or avoid.search(url + " " + title + " " + r["description"])
    ):
        return "content"
    if (
        text.count("�") > 3
        or len(noise.findall(text)) >= 2
        or re.search(
            r"\b(book a demo|contact sales|free shipping|add to cart|book a call|schedule a demo|start free trial)\b",
            text,
            re.IGNORECASE,
        )
    ):
        return "commercial"
    if re.search(
        r"\b(?:chatroulette|pornhub|camsoda|nsfw|casino|trading platform|bitcoin|password cracking|"
        r"spyware|token sale|fake id|carding|visitors log|breached data|infostealer|darknet|roulette|"
        r"slots|casinos|sexcam|onlyfans|bet365|blackjack|togel|jackpot|wagering|e-betting|earn money|"
        r"pornography|web proxy|hack tool|hacker for hire|roulette|cannabis|gambling|ad network|"
        r"torrent site|forex|payment gateway|fake news generator|moved permanently|gacha bot|cialis|"
        r"betting)\b|成人网站|福利网站|影视资源|港澳台直播|磁力链接|代刷|收录入口|六合彩|高利贷|新澳门|送彩金|博彩|赌场|投注|最新域名|源码下载|发卡网|私服|亚洲无码|番号|"
        r"赌博|安全防护验证|破解软件|破解资源|无法访问此网站|违法违规|解除封锁|梯子搭建|资料泄露|非官方镜像",
        text,
        re.IGNORECASE,
    ):
        return "risk"
    # Very large single-console collections include many CVs and single-page contact profiles.
    # Keep public articles and project collections with substantial reading material.
    if (
        src == "R"
        and "joshing.you" in ref
        and not (
            r["chars"] >= 800
            and r["links"] >= 8
            and (r["articles"] >= 3 or r["dates"] >= 4)
            and re.search(
                r"\b(blog|posts|articles|essays|archives|published|photographs|writing|read more|recent projects)\b",
                text,
                re.IGNORECASE,
            )
        )
    ):
        return "profile"
    if src == "D":
        if (
            not r["controls"]
            or r["chars"] < 300
            or r["lang"].startswith(("fr", "de", "ru"))
        ):
            return "not-interactive"
        if re.search(
            r"(^|[^a-z])(ai|gpt|gemini|chatgpt|claude|sora|chatbot|image generator|wallpaper|video generator|"
            r"resume builder|auth|api|vpn|casino|free download|nft|seo|saas|pricing|tokens|credits|proxy|"
            r"convert youtube|sign up|trading|torrent|bet|slots|unlock|free trial|deepfake|adult|crypto|visa|"
            r"downloader|download now|app store|google play|bypass|image enhancer|youtube|"
            r"detection bypass)([^a-z]|$)|去除?水印|下载|追剧|购物|返利|外链|营销|推广|免费资源|检测报告|贷款|财经|财务|健康|临床|问诊|投资|预测|炒股|咨询|"
            r"算命|占卜|起名|八字|命理|简历|绘图模型|登录|注册|充值|订阅|登录|付费|手机号码|身份证|车牌|企业查询|公众号|微信助手|录屏|证件|收款|小说|漫画|移植|破解|学术论文|"
            r"免费试用|一键翻译|短链接|生成视频|小红书|淘宝|抖音|变现|数字人|写真|提示词|会员",
            title + " " + r["description"],
            re.IGNORECASE,
        ):
            return "product"
        if re.search(
            r"付费|立即订阅|￥|定价|套餐|永久授权|注册领取|立即注册|微信支付|扫码付款|免费试用|扫码登录|每月.{0,3}元|充值|解锁高级|解锁全部|购买|下载客户端|手机验证码|指纹浏览器|"
            r"token充值|注册即送|下载应用|微信登录|原版素材|版权归原|信用卡|破解|梯子|大模型|换脸|算命|视频解析|批量下载|去除水印|重定向|会员服务|永久会员|full access|"
            r"download app|pro plan|subscribe now|sign in to|free credits|unlock all|free trial|app store|"
            r"google play|in-app purchase|paid plan|[$]\d+",
            text,
            re.IGNORECASE,
        ):
            return "product"
    if domain in guides:
        topic, note = guides[domain]
    else:
        topic = note = ""
    # The first W3Cay edition also has a separate rendering pass for selected JS pages.
    rendered = (
        domain in guides
        and domain in render_pass
        and r["checked"] == render_pass[domain]
    )
    if not rendered:
        if (
            r["chars"] < (55 if note else 170)
            or r["links"] + r["controls"] + r["articles"] < 1
        ):
            return "thin"
        if not note and not (
            r["heads"]
            or r["articles"]
            or r["controls"] >= 2
            or len(r["labels"]) >= 3
            or r["chars"] >= 700
        ):
            return "structure"
        if (
            src in "CKLT"
            and not note
            and (
                r["chars"] < 300
                or r["links"] < 4
                or not (r["dates"] or r["articles"] or len(r["labels"]) >= 4)
                or not shape.search(text)
            )
        ):
            return "personal"
        if (
            not note
            and r["chars"] < 500
            and re.search(
                r"enable javascript|please turn on javascript|please sign in|loading\.\.\.|redirecting|page has moved|sign up to|开启.{0,3}javascript",
                text,
                re.IGNORECASE,
            )
        ):
            return "loading"
    weights = classify(r)
    if r["title"].count(" | ") >= 4 or re.search(
        r"(?i)\b(?:grants? available|link in bio|this domain|shop online|affiliate program|"
        r"premium domains|account disabled|login page|domain sale|permanently closed|blog moved|"
        r"is moving|on sale now|new website coming|cloudflare|robot check|website expired|shop now|"
        r"unavailable|service disruption|content unavailable)\b|资源分享|免登录|不限速|网站防火墙|破解版|影视|资源下载|商店首页|最新地址|"
        r"免费看片|域名到期|暂时关闭|免翻|福利资源",
        title,
    ):
        return "title"
    topical = [
        tag
        for tag, w in weights.most_common()
        if w >= 3
        and themes[tag] not in ["独立博客", "个人主页"]
        and tag not in ["个人随笔", "科技", "互联网", "工作与产品"]
    ]
    fallback = [tag for tag, w in weights.most_common() if w >= 2]
    if not topic:
        if src == "D" and ref == "README-Game.md":
            topic = "互动游戏"
        elif (
            src in "CKLT"
            and (not topical or weights[topical[0]] < 5)
            and weights["博客"] >= 6
        ):
            topic = "独立博客"
        elif topical:
            topic = themes[topical[0]]
        elif fallback:
            topic = themes[fallback[0]]
        elif src in "CKLT" and r["dates"] >= 2:
            topic = "独立博客"
        elif src in "RH" and r["articles"] and r["chars"] >= 1000:
            topic = "人文阅读"
        elif src == "D" and r["controls"] >= 3 and language(r) == "中文":
            topic = "实用工具"
        else:
            return "unclear"
    tags = list(dict.fromkeys(topical + fallback))
    if note:
        tags = [t for t in tags if themes[t] == topic]
    tags = [
        t
        for t in tags
        if t != topic
        and (weights[t] >= 4 or themes[t] == topic or weights[t] >= 2 and not topical)
    ][:3]
    lang = language(r)
    if src == "D" and lang != "中文":
        return "language"
    # Naming additional languages must not bypass the existing review gate.
    if lang not in ("中文", "英文") and not note:
        return "language"
    return [url, title, topic, language_label(r, lang), src, ref, r["checked"], tags, note]


render_pass = {domain: date for domain, date, _ in rows("rendered.txt")}


def select(paths):
    seen = set()
    titles = set()
    fingerprints = set()
    rejected = Counter()
    sites = []
    for path in paths:
        with open(path, encoding="utf8") as f:
            for line in f:
                if not line.endswith("\n"):
                    continue
                record = json.loads(line)
                d = record[0]
                if d in seen:
                    continue
                result = evaluate(record)
                if isinstance(result, str):
                    rejected[result] += 1
                    continue
                sig = re.sub(r"[\W_]+", "", result[1].casefold())
                body = record[-1]["body"][:500].casefold()
                fp = hashlib.sha256(body.encode()).digest()
                if sig in titles or len(body) > 100 and fp in fingerprints:
                    rejected["duplicate"] += 1
                    continue
                seen.add(d)
                fingerprints.add(fp)
                titles.add(sig)
                sites.append(result)
    return sites, rejected


def report(sites, rejected):
    print(len(sites), "selected")
    for col in (2, 3, 4):
        print(Counter(r[col] for r in sites))
    print("reasons", rejected.most_common(24))


if __name__ == "__main__":
    sites, rejected = select(sys.argv[2:])
    report(sites, rejected)
    Path(sys.argv[1]).write_text(json.dumps(sites, ensure_ascii=False), encoding="utf8")
