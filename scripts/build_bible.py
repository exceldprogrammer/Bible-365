"""Builds public/bible/{KJV,WEB}/<Book>.json and src/data/structure.json.
Usage: python3 scripts/build_bible.py KJV_DIR WEB_DIR
KJV: github.com/aruljohn/Bible-kjv. WEB: github.com/TehShrike/world-english-bible (json/). Both texts are public domain."""
import json, re, sys, os
KD, WD = sys.argv[1:3]
OT = 'Genesis Exodus Leviticus Numbers Deuteronomy Joshua Judges Ruth 1Samuel 2Samuel 1Kings 2Kings 1Chronicles 2Chronicles Ezra Nehemiah Esther Job Ecclesiastes SongofSolomon Isaiah Jeremiah Lamentations Ezekiel Daniel Hosea Joel Amos Obadiah Jonah Micah Nahum Habakkuk Zephaniah Haggai Zechariah Malachi'.split()
NT = 'Matthew Mark Luke John Acts Romans 1Corinthians 2Corinthians Galatians Ephesians Philippians Colossians 1Thessalonians 2Thessalonians 1Timothy 2Timothy Titus Philemon Hebrews James 1Peter 2Peter 1John 2John 3John Jude Revelation'.split()
PP = ['Psalms', 'Proverbs']
def nice(b):
    if b == 'SongofSolomon': return 'Song of Solomon'
    if b == 'Psalms': return 'Psalm'
    return b[0] + ' ' + b[1:] if b[0].isdigit() else b
sp = lambda s: re.sub(r'\s+', ' ', s).strip()
out = []
for v in ('KJV', 'WEB'): os.makedirs(f'public/bible/{v}', exist_ok=True)
os.makedirs('src/data', exist_ok=True)
for track, books in enumerate((OT, NT, PP)):
    for b in books:
        web, starts, fresh = {}, set(), False
        for x in json.load(open(f'{WD}/{b.lower()}.json')):
            if x['type'] in ('paragraph start', 'stanza start'): fresh = True
            elif x.get('verseNumber'):
                k = (x['chapterNumber'], x['verseNumber'])
                if fresh and x.get('sectionNumber', 1) == 1: starts.add(k)
                fresh = False
                web[k] = web.get(k, '') + ' ' + x['value']
        kjv = json.load(open(f'{KD}/{b}.json'))['chapters']
        # a chapter is a list of [verse number, text]
        json.dump([[[int(v['verse']), sp(v['text'])] for v in c['verses']] for c in kjv], open(f'public/bible/KJV/{nice(b)}.json', 'w'), ensure_ascii=False, separators=(',', ':'))
        json.dump([[[vn, sp(t)] for (cn, vn), t in sorted(web.items()) if cn == n and sp(t)] for n in range(1, len(kjv) + 1)], open(f'public/bible/WEB/{nice(b)}.json', 'w'), ensure_ascii=False, separators=(',', ':'))
        out.append([nice(b), track, [[[len(v['text'].split()) for v in c['verses']], sorted(v for n, v in starts if n == int(c['chapter']))] for c in kjv]])
json.dump(out, open('src/data/structure.json', 'w'), separators=(',', ':'))
print(len(out), 'books', sum(len(b[2]) for b in out), 'chapters')
