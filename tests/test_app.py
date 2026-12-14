from fastapi.testclient import TestClient
from io import BytesIO
from PIL import Image
from app import main


def test_catalog_and_save_persist(tmp_path, monkeypatch):
    monkeypatch.setattr(main, "DB_PATH", tmp_path / "test.db")
    client = TestClient(main.app)
    items = client.get('/api/items').json()
    assert {item['level'] for item in items} == {'B1', 'B2', 'C1', 'C2'}
    assert {item['kind'] for item in items} == {'word', 'phrase'}
    assert len({item['id'] for item in items}) == len(items)
    assert all(item['definition'] and item['example'] for item in items)
    assert client.put('/api/saved/1').json() == {'saved': True}
    assert client.put('/api/saved/1').status_code == 200
    assert TestClient(main.app).get('/api/saved').json() == {'ids': [1]}
    assert client.delete('/api/saved/1').json() == {'saved': False}
    assert client.delete('/api/saved/1').status_code == 200
    assert client.get('/api/saved').json() == {'ids': []}
    assert client.put('/api/saved/999').status_code == 404
    assert client.delete('/api/saved/999').status_code == 404


def test_image_fallback_and_upload_validation(monkeypatch, tmp_path):
    monkeypatch.setattr(main, 'DB_PATH', tmp_path / 'test.db')
    monkeypatch.setattr(main, "ROOT", tmp_path)
    (tmp_path / "static").mkdir()
    (tmp_path / "static" / "illustration.svg").write_text("<svg/>")
    monkeypatch.delenv('S3_BUCKET', raising=False)
    client = TestClient(main.app)
    response = client.get('/api/images/1')
    assert response.status_code == 200
    assert response.headers['content-type'].startswith('image/svg+xml')
    assert client.get('/api/images/999').status_code == 404
    assert client.put('/api/images/1', content=b'x', headers={'Content-Type': 'image/png'}).status_code == 415
    assert client.put('/api/images/1', content=b'\xff\xd8\xffx', headers={'Content-Type': 'image/jpeg'}).status_code == 503


def test_s3_stream_and_upload(monkeypatch):
    class Body:
        closed = False
        def iter_chunks(self, chunk_size):
            yield b'image bytes'
        def close(self):
            self.closed = True
    class S3:
        body = Body()
        uploaded = None
        def get_object(self, **kwargs):
            assert kwargs['Key'] == 'cards/1.jpg'
            return {'Body': self.body}
        def upload_fileobj(self, file, bucket, key, ExtraArgs):
            self.uploaded = (file.read(), bucket, key)
    s3 = S3()
    monkeypatch.setenv('S3_BUCKET', 'test')
    monkeypatch.setattr(main, 's3_client', lambda: s3)
    client = TestClient(main.app)
    assert client.get('/api/images/1').content == b'image bytes'
    assert s3.body.closed
    assert client.put('/api/images/1', content=b'bad', headers={'Content-Type': 'image/jpeg'}).status_code == 400
    assert client.put('/api/images/1', content=b'\xff\xd8\xffabc', headers={'Content-Type': 'image/jpeg'}).status_code == 400
    assert s3.uploaded is None
    image = BytesIO()
    Image.new('RGB', (2, 2), 'red').save(image, format='JPEG')
    jpeg = image.getvalue()
    assert client.put('/api/images/1', content=jpeg, headers={'Content-Type': 'image/jpeg'}).status_code == 200
    assert s3.uploaded == (jpeg, 'test', 'cards/1.jpg')


def test_original_ids_and_new_topics():
    by_id = {item['id']: item for item in main.ITEMS}
    assert [by_id[i]['term'] for i in range(1, 13)] == [
        'curious', 'make a plan', 'notice', 'figure out', 'reliable',
        'take your time', 'hesitate', 'come up with', 'subtle', 'resilient',
        'weigh the options', 'nuance',
    ]
    assert len(by_id) == len(main.ITEMS)
    for topic in ('it', 'ai', 'everyday'):
        assert len([item for item in main.ITEMS if item['topic'] == topic]) >= 5
    assert {'word', 'phrase'} <= {item['kind'] for item in main.ITEMS if item['topic'] == 'everyday'}


def test_study_page_and_image_fallback_priority(tmp_path, monkeypatch):
    monkeypatch.setattr(main, 'DB_PATH', tmp_path / 'test.db')
    monkeypatch.setattr(main, "ROOT", tmp_path)
    static = tmp_path / "static"
    images = static / "card-images"
    images.mkdir(parents=True)
    (static / "illustration.svg").write_text("<svg/>")
    (static / "index.html").write_text("study page")
    (static / "landing.html").write_text("welcome page")
    (static / "saved.html").write_text("saved page")
    (images / "1.jpg").write_bytes(b"bundled jpeg")
    class Body:
        def iter_chunks(self, chunk_size):
            yield b"s3 jpeg"
        def close(self):
            pass
    class S3:
        def get_object(self, **kwargs):
            return {"Body": Body()}
    client = TestClient(main.app)
    assert client.get('/').text == 'welcome page'
    assert client.get('/saved').text == 'saved page'
    assert client.get('/setup').text == 'study page'
    assert client.get('/study').text == 'study page'
    monkeypatch.setattr(main, 's3_client', lambda: None)
    assert client.get('/api/images/1').content == b'bundled jpeg'
    assert client.get('/api/images/2').content == b'<svg/>'
    monkeypatch.setenv('S3_BUCKET', 'test')
    monkeypatch.setattr(main, 's3_client', lambda: S3())
    assert client.get('/api/images/1').content == b's3 jpeg'
    def unavailable():
        raise OSError('storage unavailable')
    monkeypatch.setattr(main, 's3_client', unavailable)
    assert client.get('/api/images/1').content == b'bundled jpeg'


def test_expanded_collection_and_original_illustrations():
    from collections import Counter
    assert Counter(item['kind'] for item in main.ITEMS) == {'word': 200, 'phrase': 200}
    assert len({item['id'] for item in main.ITEMS}) == 400
    assert len({(item['kind'], item['term'].casefold()) for item in main.ITEMS}) == 400
    assert {item['id'] for item in main.ITEMS} == set(range(1, 401))
    assert all(item['definition'] and item['example'] and item['level'] in {'B1', 'B2', 'C1', 'C2'} for item in main.ITEMS)
    for topic in ('it', 'ai', 'everyday'):
        assert {'word', 'phrase'} <= {item['kind'] for item in main.ITEMS if item['topic'] == topic}
    images = main.ROOT / 'static' / 'card-images'
    assert all((images / f'{i}.jpg').is_file() for i in list(range(1, 28)) + [230, 242, 247, 248])
    assert 'No image' in (main.ROOT / 'static' / 'illustration.svg').read_text()


def test_welcome_and_setup_keep_navigation_and_controls():
    from html.parser import HTMLParser
    class Page(HTMLParser):
        def __init__(self):
            super().__init__()
            self.ids, self.links, self.dialogs = set(), [], []
        def handle_starttag(self, tag, attrs):
            values = dict(attrs)
            if tag == 'dialog':
                self.dialogs.append(values)
            if 'id' in values:
                self.ids.add(values['id'])
            if tag == 'a' and 'href' in values:
                self.links.append(values['href'])
    welcome, setup = Page(), Page()
    welcome.feed((main.ROOT / 'static' / 'landing.html').read_text())
    setup.feed((main.ROOT / 'static' / 'index.html').read_text())
    assert any(dialog.get('id') == 'studyDialog' and dialog.get('aria-labelledby') == 'studyDialogTitle' for dialog in setup.dialogs)
    assert '/setup' in welcome.links
    assert '/saved' in welcome.links and '/saved' in setup.links
    assert '/' in setup.links
    assert {'browseTab', 'reviewTab', 'levelFilters', 'typeFilters', 'topicFilter',
            'countFilter', 'practiceMode', 'startPractice', 'studyDialog', 'exitPractice', 'practiceArea',
            'saveBtn', 'imageUpload', 'flipBtn', 'prevBtn', 'nextBtn'} <= setup.ids


def test_ielts_collection():
    from collections import Counter
    items = [item for item in main.ITEMS if item['topic'] == 'ielts']
    assert len(items) == 150
    assert {item['id'] for item in items} == set(range(201, 301)) | set(range(351, 401))
    assert Counter(item['kind'] for item in items) == {'word': 75, 'phrase': 75}
    assert {item['level'] for item in items} == {'B2', 'C1', 'C2'}
    counts = Counter(skill for item in items for skill in item['skills'])
    assert all(counts[skill] >= 20 for skill in ('speaking', 'reading', 'writing'))
    assert all(item['definition'] and item['example'] and item['skills'] for item in items)


def test_image_availability_priority(tmp_path, monkeypatch):
    monkeypatch.setattr(main, 'DB_PATH', tmp_path / 'test.db')
    monkeypatch.setattr(main, 'ROOT', tmp_path)
    directory = tmp_path / 'static' / 'card-images'
    directory.mkdir(parents=True)
    (directory / '1.jpg').write_bytes(b'local')
    client = TestClient(main.app)
    monkeypatch.setattr(main, 's3_client', lambda: None)
    assert client.get('/api/images/1/availability').json() == {'available': True, 'source': 'bundled'}
    assert client.get('/api/images/28/availability').json() == {'available': False}
    assert client.get('/api/images/999/availability').status_code == 404
    class S3:
        def head_object(self, **kwargs):
            assert kwargs['Key'] == 'cards/28.jpg'
    monkeypatch.setenv('S3_BUCKET', 'test')
    monkeypatch.setattr(main, 's3_client', lambda: S3())
    assert client.get('/api/images/28/availability').json() == {'available': True, 'source': 'upload'}
    def unavailable():
        raise OSError('storage unavailable')
    monkeypatch.setattr(main, 's3_client', unavailable)
    assert client.get('/api/images/1/availability').json() == {'available': True, 'source': 'bundled'}
    assert client.get('/api/images/28/availability').json() == {'available': False}


def test_commons_selection_cache_and_precedence(tmp_path, monkeypatch):
    monkeypatch.setattr(main, 'ROOT', tmp_path)
    monkeypatch.setattr(main, 'DB_PATH', tmp_path / 'test.db')
    monkeypatch.setattr(main, 's3_client', lambda: None)
    image_dir = tmp_path / 'static' / 'card-images'
    image_dir.mkdir(parents=True)
    info = {'title':'File:Example.jpg', 'author':'Example author', 'license':'CC BY 4.0', 'source_url':'https://commons.wikimedia.org/wiki/File:Example.jpg', 'license_url':'https://creativecommons.org/licenses/by/4.0', 'thumbnail':'https://upload.wikimedia.org/example.jpg'}
    monkeypatch.setattr(main.commons, 'search', lambda term: [info])
    monkeypatch.setattr(main.commons, 'fetch_selected', lambda title: (info, b'commons image', 'image/jpeg'))
    client = TestClient(main.app)
    assert client.get('/api/commons/search/28').json()['results'] == [info]
    assert client.post('/api/commons/select/28', json={'title':info['title']}).status_code == 200
    result = client.get('/api/images/28/availability').json()
    assert result['source'] == 'commons' and result['attribution'] == info
    assert client.get('/api/images/28').content == b'commons image'
    (image_dir / '28.jpg').write_bytes(b'bundled')
    assert client.get('/api/images/28').content == b'bundled'
    assert client.get('/api/images/28/availability').json()['source'] == 'bundled'
    class Body:
        def iter_chunks(self, chunk_size): yield b'user upload'
        def close(self): pass
    class S3:
        def head_object(self, **kwargs): pass
        def get_object(self, **kwargs): return {'Body':Body()}
    monkeypatch.setenv('S3_BUCKET', 'test')
    monkeypatch.setattr(main, 's3_client', lambda:S3())
    assert client.get('/api/images/28').content == b'user upload'
    assert client.get('/api/images/28/availability').json()['source'] == 'upload'


def test_commons_metadata_validation():
    from app import commons
    def data(license_name='CC BY 4.0', author='<a>Author</a>', url='https://upload.wikimedia.org/example.jpg'):
        return {'query':{'pages':{'1':{'title':'File:Example.jpg','imageinfo':[{'mime':'image/jpeg', 'thumburl':url, 'descriptionurl':'https://commons.wikimedia.org/wiki/File:Example.jpg', 'extmetadata':{'LicenseShortName':{'value':license_name}, 'LicenseUrl':{'value':'https://creativecommons.org/licenses/by/4.0'}, 'Artist':{'value':author}}}]}}}}
    assert commons.candidates(data())[0]['author'] == 'Author'
    assert commons.candidates(data(license_name='All rights reserved')) == []
    assert commons.candidates(data(author='')) == []
    assert commons.candidates(data(url='https://evil.example/image.jpg')) == []


def test_removing_one_saved_card_preserves_other_favorites(tmp_path, monkeypatch):
    monkeypatch.setattr(main, 'DB_PATH', tmp_path / 'favorites.db')
    client = TestClient(main.app)
    assert client.put('/api/saved/1').status_code == 200
    assert client.put('/api/saved/2').status_code == 200
    assert client.delete('/api/saved/1').status_code == 200
    assert client.get('/api/saved').json() == {'ids': [2]}


def test_all_400_cards_have_photos():
    import json
    bundled = {int(p.stem) for p in (main.ROOT / 'static' / 'card-images').glob('*.jpg')}
    manifest = json.loads((main.ROOT / 'data' / 'commons-prefill.json').read_text(encoding='utf-8'))
    prefill = {
        int(k) for k, v in manifest.items()
        if (main.ROOT / 'static' / 'commons-prefill' / f'{k}.img').is_file() and v.get('metadata', {}).get('title')
    }
    assert (bundled | prefill) == set(range(1, 401))
