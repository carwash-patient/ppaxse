# 업체별 협찬 제안 페이지 만들기: python3 tools/make_partner.py
# partner/<slug>/index.html 을 같은 틀로 만든다. 업체가 늘면 BRANDS에 한 줄 추가.
import os, html

BRANDS = {
    'autogrooming': {
        'name': '오토그루밍',
        'greet': '먼저 긍정적으로 답해 주셔서 감사합니다.',
        'novice': '입문자는 브랜드 대신 ‘셀프세차 처음’, ‘유막 제거’를 찾습니다. ‘세차 초보부터 디테일링 고수까지’, 오토그루밍이 먼저 닿을 수 있는 사람입니다.',
        'flow': ['비 소식 · 세차날씨', '유막제거·발수코팅 가이드', '오토그루밍 클린뷰 유막제거제'],
    },
    'n09': {
        'name': '엔공구',
        'greet': '인스타그램에서 서로 팔로우만 하다가, 처음 인사드립니다.',
        'novice': '입문자는 브랜드 대신 ‘셀프세차 처음’, ‘세차용품 기본 구성’을 찾습니다. 300여 개 브랜드와 9,000가지가 넘는 상품을 갖춘 엔공구 스토어는 이 질문에 가장 넓게 답할 수 있는 곳입니다.',
        'flow': ['세차하기 좋은 날 · 세차날씨', '셀프세차용품 기본 구성 가이드', '엔공구 스토어 · 듀플렉스 듀'],
        'extra': '<div class="card hl" style="margin-top:6px"><p class="k">한 가지 더</p><h3>세차장 사장님과도 이어집니다</h3><p class="muted small">빡세에는 전국 세차장 1만 1,625곳과, 사장님이 매장 정보를 직접 보내는 통로가 있습니다. 세차장·시공업체에 상품을 공급하는 엔공구 B2B와도 나중에 함께 이야기할 수 있기를 기대합니다. 이번 제안의 범위는 아닙니다.</p></div>',
    },
    '2ps': {
        'name': '2PS AUTO CARE',
        'greet': '통화로 먼저 좋은 말씀 주셔서 감사합니다. 말씀드린 대로 정식으로 정리해 보내 드리니, 보시고 결정해 주셔도 충분합니다.',
        'novice': '셀프세차를 막 시작한 사람은 화학 성분이 강한 제품을 부담스러워합니다. 식물성 성분으로 ‘뿌리고 닦기만’ 하면 되는 2PS AUTO CARE는 이런 입문자에게 먼저 닿기 좋은 제품입니다.',
        'flow': ['세차하기 좋은 날 · 세차날씨', '셀프세차장 실내 세차 가이드', '2PS PERFECT CAR CARE'],
        'what': '매주 이벤트 경품을 2PS 제품으로. 한 달 8개(주 2개) 기준, 500ml 본품이나 100ml 소용량 중 편하신 쪽으로. 세차 타월도 함께 주시면 감사히 쓰겠습니다',
        'what_note': '수량·용량·품목은 모두 편하신 대로 맞추겠습니다. 수량에 맞춰 당첨 구성을 조정합니다',
        'when': '시작 시기는 편하신 때로 조율하고, 앱 출시 후 6개월(2027년 7월)까지',
        'extra': '<div class="card hl" style="margin-top:6px"><p class="k">함께 시작하는 사이</p><h3>2PS도, 빡세도 이제 막 시작했습니다</h3><p class="muted small">2PS가 여러 차례 테스트를 거쳐 제품을 다듬어 온 것처럼, 빡세도 매일 정보를 고치며 키우고 있습니다. 빡세 앱이 1월 정식 출시될 때, 처음부터 함께한 브랜드로 2PS를 소개하고 싶습니다.</p></div>',
    },
}

CSS = """
:root{--bg:#F2F1EC;--ink:#262B33;--muted:#5A5F66;--line:#E2DFD6;--lime:#B5C95F;--olive:#56661A;--panel:#30353D;--orange:#9A4F12}
*{box-sizing:border-box;margin:0;padding:0}
html,body{background:var(--bg);color:var(--ink);font-family:'Noto Sans KR',-apple-system,sans-serif;font-size:16px;line-height:1.7;word-break:keep-all}
.wrap{max-width:760px;margin:0 auto;padding:20px 20px 60px}
.top{display:flex;align-items:center;justify-content:space-between;margin-bottom:28px}
.brand{display:flex;align-items:center;gap:8px;text-decoration:none;color:var(--ink);font-weight:900;font-size:17px}
.brand img{width:32px;height:32px;border-radius:9px}
.brand em{color:#D9822B;font-style:normal}
.top a.site{font-size:13px;color:var(--muted);text-decoration:none;border:1px solid var(--line);padding:6px 12px;border-radius:999px;background:#fff}
h1,h2{font-family:'Black Han Sans','Noto Sans KR',sans-serif;font-weight:400;letter-spacing:0;line-height:1.3}
h1{font-size:34px;margin:6px 0 18px}
h2{font-size:26px;margin:4px 0 14px}
h3{font-size:17px;font-weight:900;line-height:1.45}
.eyebrow{font-size:13px;font-weight:700;color:var(--olive)}
section{padding:34px 0;border-top:1px solid var(--line)}
section.first{border-top:none;padding-top:0}
p{margin-bottom:10px}
.muted{color:var(--muted)}
.small{font-size:14px}
.card{background:#fff;border:1px solid var(--line);border-radius:18px;padding:18px 20px;margin-bottom:12px}
.card.hl{border:2px solid var(--lime)}
.card.dark{background:var(--ink);border:none;color:#F2F1EC}
.card.dark .muted{color:#C2C4BC}
.card .k{font-size:13px;font-weight:700;color:var(--olive);margin-bottom:2px}
.dark .k{color:var(--lime)}
.shot{position:relative;margin:14px 0 8px}
.shot img{display:block;width:100%;height:auto;border-radius:14px;border:1px solid var(--line);background:#fff}
.shot .pc{position:absolute;left:10px;top:10px;font-size:12px;font-weight:700;padding:3px 9px;border-radius:7px;background:var(--ink);color:#F2F1EC}
.shot .ex{position:absolute;right:10px;top:10px;font-size:12px;font-weight:700;padding:3px 9px;border-radius:7px;background:var(--orange);color:#fff}
.cap{font-size:14px;color:var(--muted)}
.nums{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:14px 0}
.num{background:var(--ink);color:#F2F1EC;border-radius:16px;padding:16px 18px}
.num b{display:block;font-family:'Black Han Sans','Noto Sans KR',sans-serif;font-weight:400;font-size:28px;color:var(--lime);line-height:1.2}
.num span{font-size:13px;color:#C2C4BC}
.tl{list-style:none;margin:10px 0}
.tl li{display:flex;gap:14px;padding:10px 0;border-bottom:1px solid var(--line);font-size:15px}
.tl li b{flex:0 0 96px}
.grid3 .card{margin-bottom:10px}
.tag{display:inline-block;font-size:13px;font-weight:700;padding:5px 12px;border-radius:999px;background:#E6EFBE;color:#4A5716;margin:3px 2px}
.tag.dark{background:var(--ink);color:#F2F1EC}
.arrow{color:var(--muted);margin:0 2px}
table{width:100%;border-collapse:collapse;margin-top:6px}
td{padding:12px 6px;border-bottom:1px solid var(--line);vertical-align:top;font-size:15px}
td:first-child{width:92px;font-weight:900}
td .muted{display:block;font-size:13px;margin-top:2px}
.insta{background:var(--ink);border-radius:22px;padding:26px 24px;color:#F2F1EC;max-width:360px;margin:16px auto 8px}
.insta .t{font-family:'Black Han Sans','Noto Sans KR',sans-serif;font-size:32px;line-height:1.2;margin:12px 0 8px}
.insta .s{color:#C2C4BC;font-size:14px}
.insta .f{border-top:1px solid #454B55;margin-top:60px;padding-top:12px;font-size:13px;color:#C2C4BC}
.insta .pill{display:inline-block;font-size:12px;font-weight:700;padding:4px 10px;border-radius:999px;background:#3F4A22;color:#DCE8A6}
.cta{background:var(--lime);border-radius:24px;padding:28px 22px;margin-top:10px}
.cta h2{margin-top:0}
.btns{display:flex;flex-direction:column;gap:10px;margin-top:16px}
.btn{display:flex;align-items:center;justify-content:center;min-height:52px;border-radius:14px;font-weight:900;text-decoration:none;font-size:16px}
.btn.p{background:var(--ink);color:#F2F1EC}
.btn.g{background:#fff;color:var(--ink)}
footer{margin-top:30px;font-size:12px;color:var(--muted);text-align:center}
@media(min-width:700px){h1{font-size:44px}h2{font-size:30px}.nums{grid-template-columns:repeat(4,1fr)}.grid3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px}.btns{flex-direction:row}.btn{flex:1}}
"""

def shot(src, alt, ex=False):
    e = '<span class="ex">화면 예시(실제 제품 아님)</span>' if ex else ''
    return f'<div class="shot"><img src="../img/{src}" alt="{html.escape(alt)}" loading="lazy"><span class="pc">PC 화면</span>{e}</div>'

def page(slug, b):
    n = b['name']
    flow = ' <span class="arrow">→</span> '.join(
        f'<span class="tag{" dark" if i == len(b["flow"]) - 1 else ""}">{html.escape(x)}</span>' for i, x in enumerate(b['flow']))
    return f"""<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow">
<link rel="icon" href="../../icons/favicon-32.png" type="image/png">
<link rel="apple-touch-icon" href="../../icons/apple-touch-icon.png">
<meta name="theme-color" content="#F2F1EC">
<title>{n} 창립 파트너 제안 · 빡세</title>
<meta name="description" content="세차하러 가기 직전의 사람들, 빡세에서 만나 보세요. 빡세가 {n}에 드리는 이벤트 경품 협찬 제안입니다.">
<meta property="og:type" content="website">
<meta property="og:site_name" content="빡세">
<meta property="og:title" content="빡세 × {n} · 창립 파트너 제안">
<meta property="og:description" content="세차하러 가기 직전의 사람들, 빡세에서 만나 보세요.">
<meta property="og:url" content="https://ppaxse.com/partner/{slug}/">
<meta property="og:image" content="https://ppaxse.com/icons/og.png">
<link href="https://fonts.googleapis.com/css2?family=Black+Han+Sans&family=Noto+Sans+KR:wght@400;700;900&display=swap" rel="stylesheet">
<style>{CSS}</style>
</head>
<body>
<div class="wrap">
<div class="top"><a class="brand" href="../../"><img src="../../icons/icon-192.png" alt="">빡<em>세</em></a><a class="site" href="../../">빡세 둘러보기 →</a></div>

<section class="first">
<p class="eyebrow">{n} 창립 파트너 제안 · 세차장 지도 빡세 · 2026년 11월</p>
<h1>세차하러 가기 직전의 사람들,<br>빡세에서 만나 보세요.</h1>
<div class="card"><p class="k">빡세는</p><p>전국 세차장 1만 1,625곳을 <b>세차하는 사람 기준</b>으로 정리한 지도 + 세차날씨 + 세차 가이드</p></div>
<div class="card hl"><p class="k">부탁드리는 것</p><p><b>이벤트 경품 협찬.</b> 돈이 아니라 제품입니다. 경품 배송은 빡세가 직접 합니다.</p></div>
<div class="card"><p class="k">그다음</p><p>2027년 7월, 협찬 기간의 숫자를 들고 정식 광고·입점을 제안드립니다. <b>창립 파트너는 우대합니다.</b></p></div>
{shot('map.jpg', '빡세 세차장 지도 PC 화면')}
<p class="cap">이 페이지에 담긴 화면은 모두 PC에서 찍은 실제 빡세 화면입니다(2026년 11월 27일). 같은 화면이 휴대폰과 앱에서도 열립니다.</p>
</section>

<section>
<p class="eyebrow">빡세를 만든 이유</p>
<h2>세차장은 많은데, 가 보기 전엔 아무것도 알 수 없었습니다.</h2>
<p class="muted">폼건을 쓸 수 있는지, 온수가 나오는지, 하부세차가 되는지. 셀프세차를 20년 넘게 하면서 매번 직접 가 봐야 알았습니다. 지도 앱은 위치는 알려 주지만, 세차하는 사람이 궁금한 건 알려 주지 않습니다.</p>
<p><b>그래서 직접 만들었습니다.</b> 세차하는 사람의 눈으로 정리한 세차장 지도, 빡세.</p>
{shot('d1.jpg', '세차장 상세: 최근 확인, 폼건·하부세차·24시간')}
</section>

<section>
<p class="eyebrow">만든 사람 · 대표 안수일</p>
<h2>지점을 세우고 안정시켜 온 10년의 운영 경험으로 빡세를 키웁니다.</h2>
<div class="card"><h3>여러 지역·계열사 지점 안정화</h3><p class="muted small">교육서비스업 10년 넘게. 어려운 지점을 맡아 안정 궤도에 올리는 역할</p></div>
<div class="card"><h3>중소도시 첫 프로젝트 총괄</h3><p class="muted small">일산 첫 지점을 설립부터 안정화까지 총괄</p></div>
<div class="card"><h3>지점 대표자</h3><p class="muted small">운영·관리·인사를 직접 총괄</p></div>
<div class="card"><h3>마케팅 10년 이상, 직접</h3><p class="muted small">키워드 광고·바이럴을 직접 기획하고 집행</p></div>
<div class="card dark"><p class="k">그래서 빡세는</p><p><b>이용자에게는</b> 정확한 정보. 검수와 확인을 운영의 기본으로 둡니다.</p><p><b>세차장 점주·세차용품 업체에게는</b> 실제로 작동하는 새 마케팅 창구.</p><p class="muted small">빠르게, 그러나 무너지지 않게 키우는 일. 지난 10년 동안 해 온 일입니다. 저 역시 셀프세차 20년 차, 빡세의 이용자입니다.</p></div>
</section>

<section>
<p class="eyebrow">이용자에게 주는 것 ① 세차장 정보</p>
<h2>세차장마다, 세차하는 사람이 궁금한 것만 정리합니다.</h2>
{shot('d2.jpg', '지도와 세차장 상세 시설 정보')}
<p class="cap"><b>종류별 지도</b> 셀프·손세차·디테일링·노터치·자동세차를 핀 색으로 구분 · <b>시설 정보</b> 폼건·하부세차·매트 세척기·24시간 등을 이용자 확인으로 계속 갱신 · <b>사장님 통로</b> 상세 화면마다 ‘매장 정보 직접 알려주기’</p>
</section>

<section>
<p class="eyebrow">이용자에게 주는 것 ② 언제, 어떻게</p>
<h2>언제 세차할지, 어떻게 할지까지 알려 줍니다.</h2>
{shot('weather.jpg', '세차하기 좋은 날 10일 달력')}
<p class="cap"><b>세차하기 좋은 날.</b> 비 소식으로 날마다 추천·비추</p>
{shot('guide.jpg', '세차 가이드 목록')}
<p class="cap"><b>세차 가이드 21편.</b> 입문·차 상태별·계절·더 깔끔하게</p>
</section>

<section>
<p class="eyebrow">지금까지, 그리고 진행 중</p>
<h2>11월 14일 공개. 작게 시작했지만 빠르게 움직이고 있습니다.</h2>
<div class="nums">
<div class="num"><b>11,625곳</b><span>전국 세차장</span></div>
<div class="num"><b>1,330명</b><span>공개 12일 방문자(11/14~25), 광고비 0원</span></div>
<div class="num"><b>72건</b><span>이용자가 남긴 한마디</span></div>
<div class="num"><b>92건</b><span>이용자 세차장 제보</span></div>
</div>
<ul class="tl">
<li><b>11월 14일</b><span>웹 공개. 매주 ‘한마디 남기고 기프티콘 받기’ 이벤트 운영 중</span></li>
<li><b>11월 26일</b><span>새 디자인 적용, 세차장 사장님이 매장 정보를 직접 보내는 페이지 운영</span></li>
<li><b>12월</b><span>안드로이드 앱 비공개 테스트. 세차용품 탭을 테스터에게 먼저 공개</span></li>
<li><b>2027년 1월</b><span>Play 스토어 정식 출시, 세차용품 탭 공개. 아이폰 앱은 이어서 준비</span></li>
</ul>
<p class="cap">숫자 출처: 빡세 운영 DB. 방문자 = 하루 기준 서로 다른 기기 수</p>
</section>

<section>
<p class="eyebrow">준비 중 · 세차용품 탭</p>
<h2>제품보다 쓰는 법을 먼저. 그다음에 제품으로 잇습니다.</h2>
{shot('goods_use.jpg', '세차용품 탭: 용도별·오염별로 고르기')}
<p class="cap"><b>무엇을, 언제 쓰는지.</b> 입문 5단계·용도별 10가지·오염별 8가지(유막·철분·제설제 등)</p>
{shot('goods_rec.jpg', '추천 제품·브랜드 소개 예시 화면', ex=True)}
<p class="cap"><b>추천 제품·브랜드 소개.</b> 직접 사용·제품 제공·광고·제휴를 숨기지 않고 표시. 아직 비공개이며, 화면 속 제품명·브랜드는 모두 자리 표시입니다.</p>
</section>

<section>
<p class="eyebrow">{n}에게 빡세가 의미 있는 이유</p>
<h2>구제 청바지가 필요한 사람은 백화점이 아니라 구제숍에 갑니다.</h2>
<p class="muted">유튜브·인스타·네이버는 노출이 많고, 빡세는 적습니다. 대신 들어오는 사람이 다릅니다.</p>
<div class="grid3">
<div class="card"><p class="k">1. 목적</p><h3>세차하려고 들어온 사람</h3><p class="muted small">세차장을 찾으러 온 사람이 같은 곳에서 가이드와 용품을 만납니다. 빡세를 찾는 사람에게 닿는 것이 곧 {n}의 노출입니다.</p></div>
<div class="card"><p class="k">2. 시점</p><h3>세차 직전, 문제를 겪는 순간</h3><p class="muted small">‘주말이 세차하기 좋은 날’을 본 사람은 용품을 챙기기 직전이고, 유막 가이드를 읽는 사람은 지금 앞유리가 뿌연 사람입니다.</p></div>
<div class="card"><p class="k">3. 입문자</p><h3>아직 브랜드를 모르는 사람</h3><p class="muted small">{html.escape(b['novice'])}</p></div>
</div>
<p style="margin-top:8px">{flow}</p>
<p class="cap">이렇게 이어지는 흐름을 만듭니다.</p>
{b.get('extra','')}
</section>

<section>
<p class="eyebrow">제안</p>
<h2>지금은 돈이 아니라, 이벤트 경품을 부탁드립니다.</h2>
{shot('event.jpg', '빡세 주간 이벤트: 한마디 남기고 기프티콘 받기')}
<p class="cap">지금 매주 진행 중인 이벤트. 이용자가 세차장에 한마디를 남기면 응모됩니다. 이 경품을 {n} 제품으로 바꾸고 싶습니다.</p>
<table>
<tr><td>무엇을</td><td>{b.get('what', '매주 이벤트 경품을 ' + n + ' 제품으로. 품목과 수량은 협의')}<span class="muted">{b.get('what_note', '수량에 맞춰 당첨 구성을 조정합니다(예: 회원은 세차용품, 그 외는 기프티콘)')}</span></td></tr>
<tr><td>기간</td><td>{b.get('when', '합의 시점부터 앱 출시 후 6개월(2027년 7월)까지')}<span class="muted">협찬은 언제든지 멈추셔도 괜찮습니다</span></td></tr>
<tr><td>배송</td><td>빡세가 제품을 받아 당첨자에게 직접 발송. 당첨자 개인정보는 넘기지 않습니다</td></tr>
<tr><td>표시</td><td>이벤트의 주인은 빡세. 경품을 주신 곳으로 ‘경품 협찬 {n}’을 밝힙니다</td></tr>
<tr><td>상품 소개</td><td>{n} 측이 원하시는 상품 설명을 빡세 세차용품 탭에 ‘협찬 제품 제공’ 표시와 함께 담아 드립니다<span class="muted">12월 앱 테스트 때 테스터에게 먼저, 2027년 1월 정식 공개</span></td></tr>
<tr><td>하지 않는 것</td><td>이용자에게 사용 후기를 요구하지 않습니다. 빡세는 평가하는 곳이 아니라 연결하는 곳입니다</td></tr>
</table>
<div class="card dark" style="margin-top:16px"><p><b>작다는 것, 알고 있습니다.</b></p><p class="muted small">그래서 지금은 비용이 아니라 제품을 부탁드립니다. 이 협찬은 빡세의 이용자를 늘리는 데 쓰입니다.</p></div>
</section>

<section>
<p class="eyebrow">창립 파트너께 드리는 것</p>
<h2>창립 파트너는 빡세 안에서 오래 기억되게 하겠습니다.</h2>
<div class="card"><h3>이벤트 크레딧</h3><p class="muted small">이벤트 페이지·당첨 발표·인스타 이벤트 게시물에 ‘경품 협찬 {n}’</p></div>
<div class="card"><h3>가이드에서 연결</h3><p class="muted small">관련 가이드에 ‘협찬 제품 제공’ 표시와 함께 소개하고 {n} 판매처로 연결</p></div>
<div class="card"><h3>세차용품 탭 메인 화면 파트너 영역</h3><p class="muted small">1월 공개 때 창립 파트너 브랜드로 소개(파트너 브랜드는 늘어날 수 있습니다)</p></div>
<div class="card"><h3>매월 리포트</h3><p class="muted small">{n} 링크 클릭 수, 빡세 이벤트 참여 수, 월별 방문자 수 등</p></div>
<div class="card hl"><h3>7월 첫 계약 우대</h3><p class="muted small">정식 광고·입점 제안 때 협찬 기간을 반영한 첫 계약 우대</p></div>
<div class="insta"><span class="pill">빡세 주간 이벤트</span><p class="t">한마디 남기고<br>세차용품 받자</p><p class="s">다녀온 세차장에 한마디 → 매주 추첨</p><p class="f">경품 협찬 · {n}</p></div>
<p class="cap" style="text-align:center">인스타 게시물 표기 예시. 이벤트는 빡세가 주최하고, 경품을 주신 곳을 아래에 밝힙니다.</p>
</section>

<section>
<p class="eyebrow">앞으로의 흐름</p>
<h2>6개월 동안 숫자를 쌓고, 7월에 정식으로 제안드리겠습니다.</h2>
<ul class="tl">
<li><b>12월</b><span>협찬 합의, 첫 경품 이벤트</span></li>
<li><b>12월</b><span>앱 비공개 테스트, 세차용품 탭 테스터 공개</span></li>
<li><b>2027년 1월</b><span>앱 정식 출시, 세차용품 탭 공개</span></li>
<li><b>매월</b><span>클릭·참여·방문자 리포트</span></li>
<li><b>2027년 7월</b><span>정식 광고·입점 제안</span></li>
</ul>
<div class="card"><p class="k">7월 제안 방향(안)</p><p><b>월 고정 광고</b>(세차용품 탭·관련 가이드 노출) 또는 <b>3·6·12개월 입점 계약</b>. 금액은 협찬 기간의 숫자를 함께 보고 정하겠습니다.</p></div>
</section>

<div class="cta">
<p class="eyebrow" style="color:#262B33">마지막으로</p>
<h2>빡세의 창립 파트너가 되어 주세요.</h2>
<p>{html.escape(b['greet'])} 편하신 방법으로 회신 주시면 품목과 일정을 맞춰 바로 시작하겠습니다.</p>
<div class="btns">
<a class="btn p" href="https://www.instagram.com/ppaxse.official/" target="_blank" rel="noopener">인스타그램 DM으로 답하기</a>
<a class="btn g" href="mailto:ppaxse@gmail.com?subject=%5B%EB%B9%A1%EC%84%B8%20%ED%98%91%EC%B0%AC%5D%20{html.escape(n)}">메일 보내기 · ppaxse@gmail.com</a>
</div>
<p class="small" style="margin-top:14px">대표 안수일 · ppaxse.com</p>
</div>
<footer>© 2026 빡세(Ppaxse) · 이 페이지는 {n}께만 보내 드린 제안 페이지입니다.</footer>
</div>
</body>
</html>
"""

# ===== 담백형 제안 페이지 (2026-12-03, 위더스 기획서 기준) =====
# 원칙: 확인된 숫자만(기준일·정의 함께), 성과·우대·리포트 약속 없음, 후기 요구 없음, 협찬 확정처럼 보이는 표현 없음.
# 숫자를 바꿀 때는 운영 DB에서 다시 세고 STATS의 기준일도 같이 고칠 것.
STATS = {
    'date': '2026.12.03',
    'places': ('11,613곳', '지도에 공개된 세차장 수', '2026.12.03 운영 DB 기준 · 이용자 수가 아닙니다'),
    'nov': ('1,411대', '11월 홈페이지 방문 기기 (11.14 공개~11.30)', '홈페이지에 접속한 기기 수 · 같은 기기는 한 번만 셈'),
}

HONEST = {
    'withus': {
        'name': '위더스',
        'wa': '와',
    },
}

def page_honest(slug, b):
    n = html.escape(b['name'])
    s = STATS
    nums = ''.join(f'<div class="num"><b>{v[0]}</b><span>{v[1]}</span><i>{v[2]}</i></div>' for v in (s['nov'], s['places']))
    return f"""<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow">
<link rel="icon" href="../../icons/favicon-32.png" type="image/png">
<link rel="apple-touch-icon" href="../../icons/apple-touch-icon.png">
<meta name="theme-color" content="#F2F1EC">
<title>빡세 × {n} 협찬 제안 · 빡세</title>
<meta name="description" content="빡세가 {n}에 드리는 이벤트 경품 협찬 제안입니다.">
<meta property="og:type" content="website">
<meta property="og:site_name" content="빡세">
<meta property="og:title" content="빡세 × {n} · 협찬 제안">
<meta property="og:description" content="세차를 좋아하는 사람들과 만나는 작은 협업을 제안합니다.">
<meta property="og:url" content="https://ppaxse.com/partner/{slug}/">
<meta property="og:image" content="https://ppaxse.com/icons/og.png">
<link href="https://fonts.googleapis.com/css2?family=Black+Han+Sans&family=Noto+Sans+KR:wght@400;700;900&display=swap" rel="stylesheet">
<style>{CSS}
.stage{{display:inline-block;font-size:12px;font-weight:900;padding:4px 10px;border-radius:999px;background:#FBE9D7;color:#8A4A10;border:1px solid #EBC29A;margin-bottom:6px}}
.num i{{display:block;font-style:normal;font-size:11.5px;color:#9EA29A;margin-top:6px;line-height:1.5}}
@media(min-width:700px){{.nums.n2{{grid-template-columns:1fr 1fr}}}}
.qty{{display:grid;grid-template-columns:1fr;gap:10px;margin:10px 0}}
@media(min-width:700px){{.qty{{grid-template-columns:1fr 1fr}}}}
.shot.sm{{max-width:560px;margin:14px auto 6px}}
.grid2{{display:grid;grid-template-columns:1fr;gap:10px;margin-top:16px}}.grid2 .card{{margin:0}}
@media(min-width:700px){{.grid2{{grid-template-columns:1fr 1fr}}}}
.qty .card b.big{{display:block;font-family:'Black Han Sans','Noto Sans KR',sans-serif;font-weight:400;font-size:30px;color:var(--olive);line-height:1.2;margin-bottom:4px}}
</style>
</head>
<body>
<div class="wrap">
<div class="top"><a class="brand" href="../../"><img src="../../icons/icon-192.png" alt="">빡<em>세</em></a><a class="site" href="../../">빡세 둘러보기 →</a></div>

<section class="first">
<span class="stage">협찬 제안 · 확정 전</span>
<p class="eyebrow">빡세 × {n}</p>
<h1>세차를 좋아하는 사람들과 만나는<br>작은 협업을 제안합니다</h1>
<p>빡세는 세차를 즐기는 사람들이 세차장 정보를 찾고 나눌 수 있도록 만든 초기 단계의 플랫폼입니다.
{n}의 세차용품을 빡세의 이용자 이벤트 경품으로 소개하고, 이벤트 운영과 배송은 빡세가 맡는 협업을 제안드립니다.</p>
{shot('map.jpg', '빡세 세차장 지도 PC 화면')}
<p class="cap">빡세 세차장 지도 PC 화면 (2026년 11월 27일 캡처). 같은 화면이 휴대폰에서도 열립니다.</p>
</section>

<section>
<p class="eyebrow">빡세의 현재 단계</p>
<h2>2026년 11월 14일에 공개한, 아직 초기의 서비스입니다.</h2>
<p>빡세는 2026년 11월 14일 홈페이지를 공개하고, 세차장 정보를 쌓으며 이용자를 늘려 가고 있습니다.
아직 초기 단계인 만큼 지금 당장 큰 홍보 효과나 판매 성과를 약속드리기는 어렵습니다.</p>
<div class="nums n2">{nums}</div>
<p class="cap">숫자 출처: 빡세 운영 DB를 직접 센 값. 운영자 기기는 빼고 셉니다. 광고비는 쓰지 않았습니다(앱 정식 출시 후 광고비 집행 예정).</p>
<div class="card dark" style="margin-top:16px"><p class="k">만든 사람 · 대표 안수일</p>
<p><b>11년 동안 마케팅을 직접 기획하고 집행해 온 사람이 빡세를 키웁니다.</b></p>
<p class="muted small">11년 동안 여러 지역의 지점을 맡아, 새 지점을 알리고 사람을 모으는 마케팅을 직접 해 왔습니다. 키워드 광고와 바이럴을 기획하고 집행하며, 무엇이 실제로 사람을 움직이는지 숫자로 확인하는 일이었습니다.</p>
<p class="muted small">빡세에서도 같은 방식으로 일합니다. 지금은 세차 가이드 글로 검색 유입을 만들고, 인스타그램 카드뉴스·릴스를 직접 만들어 올리고 있습니다. 앱 정식 출시 뒤에는 이 경험을 바탕으로 검색 광고·바이럴·SNS를 직접 운영해 이용자를 모을 계획이고, 협찬 브랜드 소개도 같은 손으로 정성껏 다루겠습니다.</p>
<p class="muted small" style="margin:0">셀프세차 20년 차, 빡세의 첫 번째 이용자이기도 합니다.</p></div>
</section>

<section>
<p class="eyebrow">지금의 이벤트</p>
<h2>매주 4명을 뽑는 이벤트를 운영하고 있습니다.</h2>
{shot('event.jpg', '빡세 주간 이벤트 화면')}
<table>
<tr><td>참여</td><td>다녀온 세차장에 ‘한마디’(짧은 후기)를 남기면 응모됩니다<span class="muted">하루 1번, 한 주 최대 3번까지 응모권</span></td></tr>
<tr><td>기간·발표</td><td>매주 토요일~금요일 응모, 다음 날 토요일 17시에 자동 추첨·발표</td></tr>
<tr><td>당첨</td><td>매주 4명 (가입 회원 중 2명 + 전체 응모자 중 2명)</td></tr>
<tr><td>지금 경품</td><td>기프티콘<span class="muted">세차장 정보를 모으고 참여를 늘리는 것이 먼저라, 지금은 세차와 직접 관계없는 기프티콘을 쓰고 있습니다</span></td></tr>
</table>
<div class="card hl" style="margin-top:16px"><p class="k">앞으로</p><p>앱 테스트 기간부터는 세차와 관련된 제품을 이벤트 경품으로 쓰고 싶습니다. 이번 제안은 {n}의 제품을 이용자들이 자연스럽게 접할 기회를 만들고, 빡세가 세차 커뮤니티로 성장하는 과정을 함께 나누기 위한 작은 시작입니다.</p></div>
</section>

<section>
<p class="eyebrow">{n}에 제안하는 협업</p>
<h2>세차용품이라면 품목은 정해 두지 않았습니다.</h2>
<p>{n}에서 편하신 제품을 제안해 주시면 함께 조율하고 싶습니다.</p>
<div class="qty">
<div class="card"><b class="big">제품 4개</b><p>4주 동안 매주 1명에게 {n} 제품을 증정하는 방식</p></div>
<div class="card"><b class="big">제품 8개</b><p>한 달 동안 매주 1~2명에게 증정하는 방식</p></div>
</div>
<p class="cap">매주 뽑는 당첨자 4명 중 일부에게 협찬 제품을 드리는 예시입니다. 주별 당첨 인원 4명은 그대로이고, 주차별 수량·이벤트 일정·제품 구성은 {n}의 재고와 사정에 맞춰 협의할 수 있습니다.</p>
<table style="margin-top:14px">
<tr><td>운영</td><td>이벤트 기획·안내·당첨자 선정과 배송은 빡세가 맡을 계획입니다<span class="muted">실제 역할과 배송 조건은 협의 후 확정합니다. 당첨자 개인정보는 {n}에 넘기지 않습니다</span></td></tr>
<tr><td>후기</td><td>제품 제공을 조건으로 후기 작성이나 긍정적인 평가를 요구하지 않습니다</td></tr>
<tr><td>중립</td><td>협찬은 빡세의 세차장 정보·검색 순서·추천에 영향을 주지 않습니다</td></tr>
</table>
</section>

<section>
<p class="eyebrow">협업이 성사되면 · 이렇게 소개됩니다</p>
<h2>{n}의 제품을 이벤트 첫 화면에서 정확하게 소개하겠습니다.</h2>
<div class="card"><p class="k">1. 이벤트 상세 화면</p><h3>제목 바로 아래에 브랜드와 제품을 밝히고, 소개합니다</h3><p class="muted small">이용자가 이벤트를 열자마자 보는 자리에 {n} 브랜드와 제공 제품을 표시합니다. 바로 아래 ‘협찬 제품 소개’ 칸에는 {n}가 원하시는 쪽으로 내용을 담습니다.</p>
<ul class="small" style="margin:8px 0 0 18px;color:var(--muted)"><li><b>제품 소개</b>: 어떤 제품인지, 어디에·어떻게 쓰는지</li><li><b>구입처</b>: 공식 몰·스토어 링크 버튼</li><li><b>업체 소개</b>: {n}가 어떤 브랜드인지, 공식 사이트 링크</li></ul>
<p class="muted small" style="margin-top:8px">문구는 {n}에서 주시거나 확인해 주신 내용만 올리고, 빡세의 제품 평가가 아니라는 점을 함께 적습니다.</p></div>
{shot('withus_event.jpg', '협찬 이벤트 상세 화면 예시: 제목 아래 협찬 브랜드·제품 표시', ex=True)}
<p class="cap">협찬 이벤트 상세 화면 예시. 브랜드·제품 이름은 가상이며, 실제로는 {n}{b.get('wa', '와(과)')} 정한 문구로 들어갑니다.</p>
<div class="card" style="margin-top:18px"><p class="k">2. 빡세 인스타그램 (협의)</p><h3>이벤트 게시물에 경품 제공 사실을 함께 밝힙니다</h3><p class="muted small">빡세 공식 인스타그램(@ppaxse.official)에 이벤트를 올릴 때, 경품을 주신 곳을 아래처럼 표기하는 방안입니다. 게시 여부와 문구는 함께 정합니다.</p></div>
<div class="insta"><span class="pill">빡세 주간 이벤트</span><p class="t">한마디 남기고<br>세차용품 받자</p><p class="s">다녀온 세차장에 한마디 → 매주 추첨</p><p class="f">경품 제공 · {n}</p></div>
<p class="cap" style="text-align:center">인스타그램 게시물 표기 예시 (실제 게시물 아님)</p>
</section>

<section>
<p class="eyebrow">고마움을 기억하는 방법</p>
<h2>처음 함께해 주신 브랜드를<br>빡세 안에 오래 남기겠습니다.</h2>
<p class="muted">빡세가 처음 걸음을 내딛던 시기에 함께해 주신 브랜드를 기록하는 공간, ‘빡세의 시작을 함께한 브랜드’를 만들 계획입니다. 홈 하단 링크와 브랜드 페이지는 협찬과 공개 범위를 {n}{b.get('wa', '와(과)')} 협의한 뒤 마련할 예정이며, 아래 그림은 지금 준비 중인 화면 예시입니다.</p>
<div class="card" style="margin-top:14px"><p class="k">1. 빡세 홈 맨 아래에 링크를 둘 예정입니다</p><p class="muted small">빡세 홈(ppaxse.com) 맨 아래 안내 줄에 ‘빡세의 시작을 함께한 브랜드’ 링크를 두는 방안입니다.</p></div>
<div class="shot"><img src="../img/withus_home.jpg" alt="빡세 홈 맨 아래 링크 예정 위치 화면 예시" loading="lazy"><span class="pc">PC 화면</span><span class="ex">협의 후 마련 예정 · 화면 예시</span></div>
<div class="shot"><img src="../img/withus_home_zoom.jpg" alt="홈 맨 아래 링크 예정 위치 확대 예시" loading="lazy"><span class="pc">PC 화면</span><span class="ex">협의 후 마련 예정 · 화면 예시</span></div>
<p class="cap">위: 빡세 홈 맨 아래(예정 위치) · 아래: 같은 부분을 크게 본 모습. 협의 후 마련 예정인 화면 예시입니다.</p>
<div class="card" style="margin-top:18px"><p class="k">2. 링크를 누르면 열릴 ‘빡세의 시작을 함께한 브랜드’ 페이지 (예정)</p><p class="muted small">빡세의 운영 원칙 아래에, 함께한 브랜드를 한 장씩 기록 카드로 놓을 계획입니다. 카드에는 브랜드명과 로고, 함께한 때, 함께한 일, 함께한 이벤트, 공식 사이트 링크를 담습니다.</p></div>
<div class="shot sm"><img src="../img/withus_brand_page.jpg" alt="빡세의 시작을 함께한 브랜드 페이지 화면 예시" loading="lazy"><span class="pc">PC 화면</span><span class="ex">협의 후 마련 예정 · 화면 예시</span></div>
<p class="cap" style="text-align:center">페이지 전체 모습 예시 (가상 화면 · 주소는 아직 공개되지 않았습니다)</p>
<div class="shot"><img src="../img/withus_brand.jpg" alt="브랜드 카드 크게 본 예시" loading="lazy"><span class="pc">PC 화면</span><span class="ex">협의 후 마련 예정 · 화면 예시</span></div>
<p class="cap">브랜드 카드를 크게 본 예시. 실제 카드는 {n}가 확인하신 내용만 올립니다.</p>
<div class="grid2">
<div class="card"><h3>처음 함께한 순서대로</h3><p class="muted small">목록은 처음 함께한 시기 순으로 놓습니다. 금액이나 수량으로 순서를 매기지 않습니다.</p></div>
<div class="card"><h3>협찬이 끝나도 남습니다</h3><p class="muted small">이벤트가 끝난 뒤에도 ‘초기 협업 기록’으로 남깁니다. 보존 여부는 {n}의 동의를 받아 정합니다.</p></div>
<div class="card"><h3>사실 그대로</h3><p class="muted small">함께한 때와 함께한 일을 사실대로 적습니다. 빡세가 제품을 평가하거나 보증하는 공간은 아닙니다.</p></div>
<div class="card"><h3>언제든 고칠 수 있게</h3><p class="muted small">공개 전 최종 화면을 먼저 보여 드리고, 수정·삭제 요청은 언제든 받습니다.</p></div>
</div>
<div class="card hl" style="margin-top:6px"><p class="small" style="margin:0">“빡세가 처음 걸음을 내딛던 시기에 함께해 주신 브랜드를 오래 기억하겠습니다.”</p></div>
<div class="card dark" style="margin-top:16px"><p><b>약속드리기 어려운 것도 먼저 말씀드립니다.</b></p><p class="muted small">빡세는 아직 성장 중인 서비스입니다. 페이지 방문, 신규 가입, 제품 판매 같은 구체적인 홍보 성과를 약속드릴 수는 없습니다. 브랜드 기록은 오래 남는 감사의 기록이며, 많은 노출을 뜻하지는 않습니다.</p></div>
</section>

<div class="cta">
<p class="eyebrow" style="color:#262B33">연락</p>
<h2>편하신 방법으로 말씀 주세요.</h2>
<p>제품, 수량, 일정 모두 {n}의 사정에 맞춰 조율하겠습니다.</p>
<div class="btns">
<a class="btn p" href="https://www.instagram.com/ppaxse.official/" target="_blank" rel="noopener">인스타그램 DM으로 답하기</a>
<a class="btn g" href="mailto:ppaxse@gmail.com?subject=%5B%EB%B9%A1%EC%84%B8%20%ED%98%91%EC%B0%AC%5D%20{n}">메일 보내기 · ppaxse@gmail.com</a>
</div>
<p class="small" style="margin-top:14px">대표 안수일 · ppaxse.com</p>
</div>
<footer>© 2026 빡세(Ppaxse) · 이 페이지는 {n}께만 보내 드린 협찬 제안 페이지입니다. 협찬은 아직 확정되지 않았습니다.</footer>
</div>
</body>
</html>
"""

if __name__ == '__main__':
    import sys
    only = set(sys.argv[1:])   # 이름을 주면 그 업체만 다시 만듦 (예: python tools/make_partner.py withus)
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'partner')
    for slug, (fn, b) in [*((k, (page, v)) for k, v in BRANDS.items()), *((k, (page_honest, v)) for k, v in HONEST.items())]:
        if only and slug not in only:
            continue
        os.makedirs(f'{root}/{slug}', exist_ok=True)
        with open(f'{root}/{slug}/index.html', 'w', encoding='utf-8', newline='\n') as f:
            f.write(fn(slug, b))
        print('wrote', slug)
