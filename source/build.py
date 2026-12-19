import sys
open('chars_app.js','w').write(open('srd_data.js').read()+'\n'+open('srd_books_data.js').read()+'\n'+open('srd_books.js').read()+'\n'+open('srd.js').read()+'\n'+open('characters.js').read()+'\n'+open('inventory.js').read()+'\n'+open('proficiency.js').read()+'\n'+open('itemres.js').read()+'\n'+open('summons.js').read()+'\n'+open('shapeshift.js').read()+'\n'+open('encounters.js').read()+'\n'+open('spells.js').read()+'\n'+open('levelup.js').read()+'\n'+open('multiclass.js').read()+'\n'+open('mechanics.js').read()+'\n'+open('backgrounds.js').read()+'\n'+open('spellbook.js').read()+'\n'+open('aoe.js').read()+'\n'+open('widgets.js').read()+'\n'+open('handout.js').read()+'\n'+open('loot.js').read()+'\n'+open('partset.js').read()+'\n'+open('matdur.js').read()+'\n'+open('harvest.js').read()+'\n'+open('srd_class_basics.js').read()+'\n'+open('srd_feat_opts.js').read()+'\n'+open('classes.js').read()+'\n'+open('homebrew.js').read()+'\n'+open('phb_subclasses.js').read()+'\n'+open('srd_feats_races.js').read()+'\n'+open('feats.js').read()+'\n'+open('importbar.js').read()+'\n'+open('quickchar.js').read()+'\n'+open('bookedit.js').read()+'\n'+open('booklist.js').read()+'\n'+open('bookside.js').read()+'\n'+open('booklib.js').read()+'\n'+open('bookmigrate.js').read()+'\n'+open('sbform.js').read()+'\n'+open('vehicles.js').read()+'\n'+open('vtt.js').read()+'\n'+open('ships.js').read()+'\n'+open('travel.js').read()+'\n'+open('campaigns.js').read()+'\n'+open('gen.js').read()+'\n'+open('walls.js').read()+'\n'+open('castledossier.js').read()+'\n'+open('fortress.js').read()+'\n'+open('dungeon.js').read()+'\n'+open('furniture.js').read()+'\n'+open('rooms.js').read()+'\n'+open('gen_room_catalog.js').read()+'\n'+open('builder.js').read()+'\n'+open('live.js').read()+'\n'+open('particles.js').read()+'\n'+open('fx_presets.js').read()+'\n'+open('effects.js').read()+'\n'+open('abilityfx.js').read()+'\n'+open('aoeshow.js').read()+'\n'+open('village.js').read()+'\n'+open('town.js').read()+'\n'+open('bench.js').read()+'\n'+open('workshop.js').read()+'\n'+open('bookcase.js').read()+'\n'+open('reader.js').read()+'\n'+open('behemoth.js').read()+'\n'+open('arcade.js').read()+'\n'+open('mmai.js').read()+'\n'+open('mashers.js').read()+'\n'+open('edsections.js').read()+'\n'+open('app.js').read())
s=open('shell.html').read()
for k,f in [('/*PARSER*/','mapparser.js'),('/*DOCMD*/','docmd.js'),('/*APP*/','localfs.js'),('/*APP2*/','richtext.js'),('/*APP3*/','chars_app.js')]:
    c=open(f).read(); assert '</script>' not in c; s=s.replace(k,c+('\n/*APP2*/' if k=='/*APP*/' else '\n/*APP3*/' if k=='/*APP2*/' else ''))
open('index.html','w').write(s)
# Local copy: same page plus a flag that switches storage to the folder it sits in.
loc=s.replace('<title>DnD Codex</title>','<title>DnD Codex</title>\n<script id="codex-local">window.__CODEX_LOCAL = true;</script>')
open('DnD Codex.html','w').write(loc)
print(len(s), len(loc))

# Guard: an unclosed { in the styles silently breaks every style after it. Stop the build if braces don't balance.
import re as _re
for _m in _re.finditer(r'<style[^>]*>(.*?)</style>', open('shell.html', encoding='utf-8').read(), _re.S):
    _css = _re.sub(r'"[^"\n]*"|\'[^\'\n]*\'', '""', _re.sub(r'/\*.*?\*/', '', _m.group(1), flags=_re.S))
    _d = 0
    for _ch in _css:
        _d += (_ch == '{') - (_ch == '}')
        if _d < 0: break
    if _d != 0: raise SystemExit(f"CSS braces don't balance in shell.html (off by {_d}); fix before shipping.")
