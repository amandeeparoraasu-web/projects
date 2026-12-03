"""Rebuild dist/index.html (single file) from the sources, keeping the site header shell."""
import pathlib, re
root = pathlib.Path(__file__).resolve().parent.parent
d = (root / 'dist/index.html').read_text()  # reuses the page shell (title, site header)
head = d[:d.index('<style>') + len('<style>')]
shell = d[d.index('</style>\n</head>'):d.index('<div id="aud"></div>') + len('<div id="aud"></div>')]
css = (root / 'aud-exam.css').read_text().rstrip('\n') + '\n' + (root / 'tools/site-shell.css').read_text()
data = ''.join((root / 'data' / f).read_text().rstrip('\n') + '\n' for f in ['hard_a.js', 'hard_b.js', 'hard_c.js', 'focus.js', 'tbs_drill.js'])
js = (root / 'aud-exam.js').read_text()
out = (head + 'html,body{margin:0;height:100%;background:#eef1f5}#aud{height:100vh}\n' + css.rstrip('\n') + '\n' + shell +
       '\n<script>\n' + data + js.rstrip('\n') + '\n\n\nAUDExam.mount(document.getElementById(\'aud\'), { defaultMode: \'study\' });\n</script>\n</body>\n</html>')
(root / 'dist/index.html').write_text(out)
print('dist/index.html', len(out.encode()))
