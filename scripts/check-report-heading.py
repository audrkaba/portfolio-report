"""Reject legacy headings and dates that disagree with the published models."""
from pathlib import Path
from datetime import datetime
import argparse, html, json, re

def text(value):
    return html.unescape(re.sub('<[^>]+>', '', value)).strip()

def check(site):
    site = Path(site)
    markup = (site/'index.html').read_text(encoding='utf8')
    headers = re.findall(r'<header\b[^>]*id="portfolio-report-header"[^>]*>.*?</header>', markup, re.S)
    assert len(headers) == 1, 'Expected one report header'
    header = headers[0]
    headings = re.findall(r'<h1\b[^>]*>(.*?)</h1>', markup, re.S)
    assert len(headings) == 1 and text(headings[0]) == 'Baltic investment plan', 'Legacy or duplicate main title'
    provenance = json.loads((site/'daily-model-provenance.json').read_bytes())
    manifest = json.loads((site/'interactive/corrected-tree/manifest.json').read_bytes())
    assert provenance['model_input_hash'] == manifest['input_hash']
    assert 'data-model-input-hash="'+manifest['input_hash']+'"' in header
    dates = provenance['market']['per_asset_quote_dates']
    baltic = sorted({v for a,v in dates.items() if not a.startswith(('US_','US:','SE'))})
    us = sorted({v for a,v in dates.items() if a.startswith(('US_','US:'))})
    assert baltic and us
    label = lambda values: values[0] if len(values)==1 else values[0]+' to '+values[-1]
    expected = 'Baltic closes '+label(baltic)+'; US closes '+label(us)+'; fund NAV dates retained individually'
    paragraphs = re.findall(r'<p\b([^>]*)>(.*?)</p>', header, re.S)
    assert len(paragraphs) == 2, 'Header must have exactly an update line and an observation-date line'
    assert 'report-updated' in paragraphs[0][0] and 'report-data-dates' in paragraphs[1][0]
    assert text(paragraphs[1][1]) == expected, 'Header observation dates differ from published model inputs'
    times = re.findall(r'<time\b[^>]*datetime="([^"]+)"[^>]*>(.*?)</time>', paragraphs[0][1], re.S)
    assert len(times) == 1
    stamp = datetime.fromisoformat(times[0][0])
    assert stamp.tzinfo is not None
    assert text(times[0][1]) == stamp.strftime('%Y-%m-%d %H:%M')
    assert text(paragraphs[0][1]) == '(updated '+stamp.strftime('%Y-%m-%d %H:%M')+')'
    return dict(passed=True, title='Baltic investment plan', updated=stamp.isoformat(), dates=expected)

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--site', default='.')
    print(json.dumps(check(parser.parse_args().site)))
