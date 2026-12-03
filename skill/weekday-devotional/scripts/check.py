#!/usr/bin/env python3
"""1TFTY 묵상 JSON 검사기: python3 check.py 묵상.json  (또는 표준 입력)
앱의 불러오기와 같은 방식으로 앞뒤 글과 ```json 표시를 걸러 낸 뒤 형식과 분량을 확인합니다."""
import json, re, sys, datetime

FIELDS = ["title", "ref", "read", "body", "question", "action", "prayer"]
DN = ["월", "화", "수", "목", "금"]

def main():
    raw = open(sys.argv[1], encoding="utf-8").read() if len(sys.argv) > 1 else sys.stdin.read()
    x = re.sub(r"```(?:json)?", "", raw, flags=re.I)
    a, b = x.find("{"), x.rfind("}")
    if a < 0 or b < a:
        print("❌ { 로 시작하는 JSON을 찾지 못했습니다."); return 1
    x = x[a:b + 1]
    try:
        o = json.loads(x)
    except json.JSONDecodeError as e:
        line = x.splitlines()[e.lineno - 1] if e.lineno - 1 < len(x.splitlines()) else ""
        print(f"❌ JSON 형식 오류 ({e.lineno}줄 {e.colno}칸): {e.msg}\n   → {line.strip()[:120]}")
        print("   글 안의 큰따옴표(\")를 ‘ ’나 “ ”로 바꾸고, 쉼표가 빠졌는지 확인하세요."); return 1

    err, warn = [], []
    for k in ["id", "title", "passage", "summary"]:
        if not str(o.get(k, "")).strip(): err.append(f"'{k}'가 비어 있습니다.")
    try:
        d = datetime.date.fromisoformat(str(o.get("id", "")))
        if d.weekday() != 6: err.append(f"id {d}는 일요일이 아닙니다.")
    except ValueError:
        err.append("id는 YYYY-MM-DD 형식의 주일 날짜여야 합니다.")
    days = o.get("days")
    if not isinstance(days, list) or len(days) != 5:
        err.append(f"days는 정확히 5개여야 합니다 (지금 {len(days) if isinstance(days, list) else '없음'}).")
        days = days if isinstance(days, list) else []
    for i, dd in enumerate(days[:5]):
        n = DN[i]
        if not isinstance(dd, dict): err.append(f"{n}요일이 올바른 형식이 아닙니다."); continue
        for f in FIELDS:
            if not str(dd.get(f, "")).strip(): err.append(f"{n}요일 '{f}'가 비어 있습니다.")
        extra = set(dd) - set(FIELDS)
        if extra: warn.append(f"{n}요일에 앱이 쓰지 않는 칸이 있습니다: {', '.join(sorted(extra))}")
        body = str(dd.get("body", ""))
        L, paras = len(body), [p for p in body.split("\n\n") if p.strip()]
        hi = 750 if i == 4 else 650
        if L and not 350 <= L <= hi: warn.append(f"{n}요일 본문 {L}자 (권장 400~{hi - 50}자)")
        if body and not 3 <= len(paras) <= 5: warn.append(f"{n}요일 본문 {len(paras)}문단 (권장 3~4문단)")
        if dd.get("prayer") and not re.match(r"(하나님|예수님|주님|아버지)", str(dd["prayer"])): warn.append(f"{n}요일 기도가 하나님·예수님·주님 부름으로 시작하지 않습니다.")
        if dd.get("ref") and not re.search(r"\d+:\d+", str(dd["ref"])): warn.append(f"{n}요일 ref '{dd['ref']}'에 장:절이 없습니다.")
        if re.search(r"(제가|저는|제 아내|제 아이|우리 집)", body): warn.append(f"{n}요일 본문에 1인칭 경험처럼 보이는 표현이 있습니다. 원고에 있는 내용인지 확인하세요.")

    for e in err: print("❌", e)
    for w in warn: print("⚠️ ", w)
    if not err:
        print(f"✅ 형식 통과: {o.get('id')} 「{o.get('title')}」 " + " / ".join(f"{DN[i]} {len(str(d.get('body','')))}자" for i, d in enumerate(days[:5])))
    return 1 if err else 0

if __name__ == "__main__":
    sys.exit(main())
