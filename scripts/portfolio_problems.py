from pathlib import Path
import re

def install():
    p = Path("index.html")
    s = p.read_bytes().decode("utf8")
    panel = Path(__file__).with_name("portfolio-problems.html").read_bytes().decode("utf8").strip()
    for key, block in [("portfolio-methodology",panel),("research-methodology",'<p id="objective-reference"><a href="#portfolio-problems">Portfolio objectives, V4 constraints and fixed-lambda IS/OOS evaluation (section 3.2)</a></p>')]:
        start = s.index("</summary>",s.index('id="'+key+'"'))+10
        end = s.find("<!-- /objectives-"+key+" -->",start)
        mark = "<!-- /objectives-"+key+" -->"
        s = s[:start]+block+mark+s[end+len(mark) if end>=0 else start:]
    summary = '<summary>3.2.9. NETSD+meanR with OOS (NETSD-OOS)</summary>'
    note = '<p id="lambda-scope">The per-origin selection below describes the earlier adaptive comparison. See <a href="#portfolio-problems">one fixed lambda across all windows</a> for the primary design.</p>'
    if summary in s and 'id="lambda-scope"' not in s:
        s = s.replace(summary, summary + note, 1)
    p.write_bytes(s.encode("utf8"))

if __name__ == "__main__":
    install()
