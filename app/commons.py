"""Bounded Wikimedia Commons search, with attribution and conservative licenses."""
import html
import io
import json
import re
from html.parser import HTMLParser
from urllib.parse import urlencode, urlparse
from urllib.request import Request, build_opener, HTTPRedirectHandler

from PIL import Image, UnidentifiedImageError

API = 'https://commons.wikimedia.org/w/api.php'
HEADERS = {'User-Agent': 'Afterword/1.0 (local vocabulary practice; Wikimedia Commons search)', 'Accept': 'application/json'}
MAX_BYTES = 5 * 1024 * 1024

class CommonsError(Exception):
    pass

class PlainText(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts = []
    def handle_data(self, data):
        self.parts.append(data)

def plain(value):
    parser = PlainText()
    parser.feed(str(value))
    return ' '.join(html.unescape(' '.join(parser.parts)).split())[:500]

def safe_url(value, hosts):
    try:
        parsed = urlparse(value)
        return parsed.scheme == 'https' and parsed.hostname in hosts and not parsed.username and not parsed.password and parsed.port in (None, 443)
    except (TypeError, ValueError):
        return False

class SafeRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not safe_url(newurl, {'commons.wikimedia.org', 'upload.wikimedia.org', 'thumb.wikimedia.org'}):
            raise CommonsError('Unsafe redirect')
        return super().redirect_request(req, fp, code, msg, headers, newurl)

opener = build_opener(SafeRedirect())

def api_request(params):
    params.update(action='query', format='json', prop='imageinfo', iiprop='url|mime|extmetadata', iiurlwidth='800')
    request = Request(API + '?' + urlencode(params), headers=HEADERS)
    try:
        with opener.open(request, timeout=8) as response:
            data = response.read(2 * 1024 * 1024 + 1)
        if len(data) > 2 * 1024 * 1024:
            raise CommonsError('Metadata too large')
        return json.loads(data)
    except CommonsError:
        raise
    except Exception as error:
        raise CommonsError('Wikimedia Commons is unavailable') from error

def candidates(data):
    results = []
    for page in data.get('query', {}).get('pages', {}).values():
        info = next(iter(page.get('imageinfo', [])), {})
        metadata = info.get('extmetadata', {})
        value = lambda key: metadata.get(key, {}).get('value', '')
        license_name, author = plain(value('LicenseShortName')), plain(value('Artist'))
        credit = plain(value('Attribution')) or author
        license_url = str(value('LicenseUrl')).strip()
        if license_url.startswith('http://creativecommons.org/'):
            license_url = 'https://' + license_url[len('http://'):]
        # Only explicit, well-defined licenses with a link and named creator.
        if not re.fullmatch(r'CC BY(?:-SA)? [234]\.0|CC0', license_name):
            continue
        if not safe_url(license_url, {'creativecommons.org'}):
            continue
        license_path = urlparse(license_url).path.rstrip('/')
        if license_name == 'CC0':
            expected_path = '/publicdomain/zero/1.0'
        else:
            match = re.fullmatch(r'CC BY(-SA)? ([234]\.0)', license_name)
            expected_path = '/licenses/' + ('by-sa' if match.group(1) else 'by') + '/' + match.group(2)
        if license_path != expected_path and not license_path.startswith(expected_path + '/'):
            continue
        thumb, source, title = info.get('thumburl', ''), info.get('descriptionurl', ''), page.get('title', '')
        if (info.get('mime') not in ('image/jpeg', 'image/png') or not author or not title.startswith('File:')
                or len(title) > 300 or not safe_url(thumb, {'upload.wikimedia.org', 'thumb.wikimedia.org'})
                or not safe_url(source, {'commons.wikimedia.org'})):
            continue
        results.append({'title': title, 'author': author, 'credit': credit, 'license': license_name,
                        'license_url': license_url, 'source_url': source, 'thumbnail': thumb})
    return results

def search(term):
    # Explicitly search filenames for the vocabulary term; the learner decides relevance.
    return candidates(api_request({'generator': 'search', 'gsrsearch': term, 'gsrnamespace': 6, 'gsrlimit': 8}))

def fetch_selected(title):
    if not isinstance(title, str) or not title.startswith('File:') or len(title) > 300:
        raise CommonsError('Invalid file title')
    found = candidates(api_request({'titles': title}))
    if not found or found[0]['title'] != title:
        raise CommonsError('Image or license metadata is unavailable')
    info = found[0]
    try:
        request = Request(info['thumbnail'], headers={'User-Agent': HEADERS['User-Agent']})
        with opener.open(request, timeout=10) as response:
            if not safe_url(response.geturl(), {'upload.wikimedia.org', 'thumb.wikimedia.org'}):
                raise CommonsError('Unsafe image URL')
            data = response.read(MAX_BYTES + 1)
        if len(data) > MAX_BYTES:
            raise CommonsError('Image exceeds 5 MB')
        with Image.open(io.BytesIO(data)) as image:
            if image.width * image.height > 20_000_000:
                raise CommonsError('Image dimensions are too large')
            if image.format not in ('JPEG', 'PNG'):
                raise CommonsError('Unsupported image format')
            mime = 'image/jpeg' if image.format == 'JPEG' else 'image/png'
            image.verify()
    except CommonsError:
        raise
    except (OSError, ValueError, UnidentifiedImageError) as error:
        raise CommonsError('Unable to download image') from error
    return info, data, mime
