"""Build the fixed random 50-record pilot from the local Drive snapshot."""
import hashlib, json, math, re, zipfile
from collections import Counter, defaultdict
from pathlib import Path
import build

ROOT = Path(__file__).resolve().parent
BASE = ROOT / "private/travel-map"
OUT = ROOT / "dist/pilot-v0.2.0"
SEED = "dee6b1f752a80bd8"
def read(path):
    return json.loads(path.read_bytes())

def draw():
    population = [f"{i:03}" for i in range(1,322)]
    return sorted(population, key=lambda n: hashlib.sha256((SEED+n).encode()).digest())[:50]

def sources():
    drive = BASE / 'drive'
    raw = [read(drive/f'{i:03}.json') for i in range(1,72)] + read(drive/'merged.json')['items']
    assert len(raw)==321
    for i,d in enumerate(raw,1):
        assert d['signalId']==f'signal-{i:03}',(i,d['signalId'])
    return {f'{i:03}':d for i,d in enumerate(raw,1)}

def note(n):
    return (BASE/'drive'/f'{n}.md').read_text(encoding='utf-8-sig')


PLACES = '大阪 東京 新宿 梅田 淺草 京都 池袋 北海道 加拿大 日本 福岡 新橋 河口湖 富士山 岡山 橫濱 山梨 柏原市 下京區 駒形 心齋橋站 天神橋筋商店街 港未來 福岡天神'.split()
ALIASES = {'大阪':['Osaka'],'東京':['Tokyo'],'新宿':['Shinjuku'],'梅田':['Umeda'],
           '淺草':['浅草','Asakusa'],'北海道':['Hokkaido'],'富士山':['Mount Fuji'],
           'ら～めん担担':['十三らーめん担担'],'阪神飯店':['大阪阪神飯店']}
RULES = {
    'food':r'(拉麵|定食|壽司|豬肉|豬扒|牛舌|和牛|燒肉|燒鳥|刺身|松葉蟹|帝王蟹|便當|三文治|飯盒|葡萄|牛扒|豉油|晚餐|午餐|黑豚)$',
    'visual_feature':r'(夜景|街景|夕陽|景觀|香檳金)$',
    'cultural_element':r'(御守|神社|寺廟|達摩|鳥居|花火大會|美術館|勝尾寺)$',
    'transportation':r'(鐵道|列車|巴士|纜車|新幹線|電車)$',
    'activity':r'^(摘葡萄|合箱|燒烤|露營|購物|攝影|散步|賞花|深度旅遊|食蟹|慢旅行)$',
    'accommodation':r'(酒店|旅館|飯店|度假村)$',
    'temporal_context':r'^(春季|夏季|秋季|冬季|[0-9]{1,2}月)$'
}

def enrich(name, types):
    result=set(types)
    if re.search(r'(推薦|攻略|查詢|搜尋|預約方法|點去|必食|懶人包|口袋名單)$',name):
        result.discard('entity')
        result.update(['user_intent','discovery_keyword'])
    elif re.search(r'(美食|住宿|自由行|一日遊|旅行貼士|景點|食店|好去處)$',name):
        result.discard('entity')
        result.update(['concept','discovery_keyword'])
    elif re.search(r'(駅|車站|橋站|鐵站|空港|機場)$',name):
        result.update(['location','transportation'])
    if name in PLACES:
        result.discard('entity')
        result.add('location')
    for kind,pattern in RULES.items():
        if re.search(pattern,name):
            result.add(kind)
    if 'food' in result:
        result.add('object')
    if name in ('摘葡萄','露營','散步','深度旅遊','食蟹','天然溫泉'):
        result.add('experience')
    return sorted(result)

def save(name, data):
    (OUT/name).write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf8')

def main():
    data=sources()
    rows={f"{r['num']:03}":r for r in read(BASE/'overview.json')['rows']}
    selected=sorted(draw())
    assert len(set(selected))==50
    archive=ROOT/'drive-download-20261223T225107Z-1-001.zip'
    files={}
    if archive.exists():
        with zipfile.ZipFile(archive) as z:
            for p in z.namelist():
                if p[:3] in selected and Path(p).suffix.lower() in build.IMAGE_TYPES:
                    files[Path(p[:3])/Path(p).name]=z.read(p)
    graph,media=build.Graph(),{}
    registry={}
    for n,d in data.items():
        for kw in d['keywords']:
            name=kw['keyword']
            if name in PLACES and not re.match(r'concept\.\d',kw['conceptId']):
                registry.setdefault(name,kw['conceptId'])
    for p in PLACES:
        registry.setdefault(p,'place:'+p)
    # A reviewed allowlist, never a blanket merge based on spelling.
    shared="""東京美食 日本旅行 京都拉麵 下午茶 藏前 天然溫泉 大阪住宿 大阪美食 大浴場 情侶住宿 親子活動 車站接送 黑毛和牛 雪蟹放題 帝王蟹放題 本ズワイ蟹 關西美食 蟹放題 團體聚餐 生日聚餐 大阪燒肉 美術館 慢活旅行 原宿 避開人潮 日本手信 日本自由行 富士急樂園 動漫周邊 動漫朝聖 日本動漫文化 東京近郊一日遊 日本寄加拿大 空運 集運 合箱 日本倉 體積重 拆外箱 加拿大尾程派送 包清關 日本網購 跨境物流 運費計算機 加拿大收貨 頭髮護理 銀座線 雨天景點 東京手信 影相打卡 冬季限定 蟹腳 梅田美食 蟹季 朋友聚餐 帝王蟹 壽司任食 蟹料理 海鮮餐廳 日本海鮮 蟹宴 海鮮控 日本美食 打卡餐廳 家庭聚餐 情侶約會餐廳 排隊等候 旅遊預算 雨天室內活動 節日聚餐 抹茶控 燒肉控 蟹膏 蟹味噌 情侶晚餐 紀念日晚餐 排隊美食 心齋橋住宿 家庭住宿 大阪自由行 四人房 東京午餐 燒肉午餐 牛舌專門店 和牛控 關西景點 蟹鍋 燒蟹""".split()
    for d in data.values():
        for kw in d['keywords']:
            if kw['keyword'] in shared:
                registry.setdefault(kw['keyword'],kw['conceptId'])
    changes=[]
    provenance={}
    for n in selected:
        d=data[n]
        sid=d['signalId']
        text=note(n)
        files[Path(n)/'note.md']=text.encode()
        meta=build.attachments(files,Path(n),media)
        row=rows[n]
        meta.update(region=row['group'] or 'Unassigned',review=row['reason'] or row['flag'],
                    driveUrl='https://drive.google.com/drive/folders/'+row['drive'])
        cats=[d['primaryCategory'],*d['secondaryCategories']]
        labels={c.get('label'):c['categoryId'] for c in cats}
        used=set()
        remap={}
        for k in d['keywords']:
            old=k['conceptId']
            name=k['keyword']
            cid=registry.get(name,old)
            if cid in used:
                cid=old
            used.add(cid)
            remap[old]=cid
            k['conceptId']=cid
            provenance[sid,cid]=(old,k['types'],k['globalDistinctiveness'])
            k['types']=enrich(name,k['types'])
            k['aliases']=sorted(set(k['aliases']+ALIASES.get(name,[])))
            k['categoryAffinity']={labels.get(a,a):v for a,v in k['categoryAffinity'].items()}
        meta['unscoredSessions']=[s for s in d['potentialSessions'] if 'sessionName' not in s]
        d['potentialSessions']=[s for s in d['potentialSessions'] if 'sessionName' in s]
        for s in d['potentialSessions']:
            s['matchingConcepts']=[remap.get(r,r) for r in s['matchingConcepts']]
        graph.ingest(d,f'{n}/signal-{n}.json',meta)
    mentions=[e for e in graph.edges if e['kind']=='contains']
    freq=Counter(e['target'] for e in mentions)
    for e in mentions:
        old,types,distinct=provenance[e['source'],e['target']]
        e.update(originalId=old,originalTypes=types,originalDistinctiveness=distinct,
                 globalDistinctiveness=round(math.log(51/(1+freq[e['target']]))/math.log(51/2),5),
                 distinctivenessMethod='50-signal smoothed IDF')
        if old!=e['target'] or types!=e['types']:
            changes.append([e['source'],e['keyword'],old,e['target'],types,e['types']])
    by_name=defaultdict(set)
    for e in mentions:
        by_name[e['keyword']].add(e['target'])
    relations=[]
    for line in (ROOT/'pilot_relations.tsv').read_text(encoding='utf8').splitlines():
        n,a,kind,b=line.split('|')
        sid='signal-'+n
        signal=graph.nodes[sid]
        quote=signal['note'].splitlines()[0] if n=='004' else signal['summary']
        assert a in quote and b in quote and quote in signal['note'],line
        def resolve(name,role):
            local=[e['target'] for e in mentions if e['source']==sid and
                   (e['keyword']==name or e['keyword'] in ALIASES.get(name,[]))]
            cid=local[0] if len(local)==1 else registry.get(name,'semantic:'+name)
            if cid not in graph.nodes:
                graph.add(cid,'concept',name,aliases=ALIASES.get(name,[]),types=enrich(name,[role]))
            if not any(e['target']==cid and e['source']==sid for e in mentions):
                graph.link(sid,cid,'contains',.7,keyword=name,aliases=[],types=graph.nodes[cid]['types'],
                           evidence=[quote],reasoningSummary='Additional relation endpoint from summary',
                           sourceConfidence=.85,globalDistinctiveness=0,distinctivenessMethod='50-signal smoothed IDF',
                           supplemental=True)
                mentions.append(graph.edges[-1])
            return cid
        src=resolve(a,'entity')
        dst=resolve(b,{'LOCATED_IN':'location','NEAR':'location','SERVES':'food',
                       'SHIPS_TO':'location','DEPARTS_FROM':'location'}.get(kind,'concept'))
        assert src!=dst
        graph.link(src,dst,kind,0.85,signalId=sid,evidence=[quote],semantic=True,
                   confidenceMethod='manual estimate of summary support',subject=a,object=b)
        relations.append(graph.edges[-1])
    freq=Counter(e['target'] for e in mentions)
    for e in mentions:
        e['globalDistinctiveness']=round(math.log(51/(1+freq[e['target']]))/math.log(51/2),5)
    result=graph.export()
    signals=[n for n in result['nodes'] if n['kind']=='signal']
    assert len(signals)==50 and all(s['sourceUrl'] and s['summary'] for s in signals)
    assert sum(not e.get('supplemental') for e in mentions)==sum(len(data[n]['keywords']) for n in selected)
    audit=dict(seed=SEED,draw=draw(),population=321,method='ascending SHA256(seed + zero-padded three-digit ID), first 50',
               changes=len(changes),multi=sum(len(e['types'])>1 for e in mentions),
               aliases=sum(bool(e['aliases']) for e in mentions),relations=len(relations),
               covered=len(set(e['signalId'] for e in relations)),images=sum(bool(s['images']) for s in signals),
               ambiguous={name:sorted(ids) for name,ids in by_name.items() if len(ids)>1})
    audit['supplemental']=sum(bool(e.get('supplemental')) for e in mentions)
    audit['reviewTerms']=[[e['source'],e['keyword']] for e in mentions
                          if re.search(r'推薦推薦|攻略攻略|^(The|Hotel|Pillow|Of|A|And)$',e['keyword'],re.I)]
    original=[e for e in mentions if not e.get('supplemental')]
    audit['typeComparison']={'source':sum(len(e['originalTypes'])>1 for e in original),
                             'enriched':sum(len(e['types'])>1 for e in original),
                             'total':len(original)}
    result['pilot']=audit
    OUT.mkdir(parents=True,exist_ok=True)
    save('graph.json',result)
    save('audit.json',dict(audit,stats=result['stats'],changeLog=changes))
    save('sample.json',[dict(id=n,title=data[n]['title'],source=graph.nodes['signal-'+n]['driveUrl']) for n in draw()])
    (OUT/'graph.html').write_text(build.render(result,media),encoding='utf8')
    print(result['stats'],{k:v for k,v in audit.items() if k not in ('draw','ambiguous')},len(audit['ambiguous']))

if __name__=='__main__':
    main()
