"""Rebuild the local inventory phone list from the archived workbook."""
import hashlib
import json
import re
from io import BytesIO
from pathlib import Path

from openpyxl import load_workbook


ROOT = Path(__file__).resolve().parents[1]
HOME = ROOT / '.local' / 'inventory'


def main():
    source = (ROOT / 'dist' / 'production.js').read_text(encoding='utf8')
    batch, _ = json.JSONDecoder().raw_decode(source.split('const stockImport = ', 1)[1])
    folder = HOME / batch['id']
    manifest = json.loads((folder / 'manifest.json').read_text(encoding='utf8'))
    raw = (folder / batch['file']).read_bytes()
    checksum = hashlib.sha256(raw).hexdigest()
    if checksum != manifest['sha256'] or checksum[:16] != batch['id']:
        raise ValueError('存档与导入批次不符')
    book = load_workbook(BytesIO(raw), data_only=True, read_only=True, keep_links=False)
    try:
        cells = list(book[batch['sheet']].values)
    finally:
        book.close()
    if cells[1][1] != '号码':
        raise ValueError('未找到号码列')
    numbers = {}
    for row, _, tail, city, plan, price in batch['rows']:
        number = str(cells[row-1][1])
        if (not re.fullmatch(r'1[3-9][0-9]{9}', number) or number[-8:] != tail
                or cells[row-1][2:5] != (city, plan, price)):
            raise ValueError(f'请核对第 {row} 行')
        numbers[row] = number
    if len(numbers) != manifest['rows'] or len(set(numbers.values())) != len(numbers):
        raise ValueError('号码数量或唯一性异常')
    # Only the verified batch ID, sheet row and digits leave the workbook.
    data = json.dumps({'id': batch['id'], 'byRow': numbers}, separators=(',', ':'))
    out = HOME / 'numbers.js'
    tmp = out.with_suffix('.tmp')
    tmp.write_text(f'applyInventoryNumbers({data});\n', encoding='utf8')
    tmp.replace(out)
    print(f'已核对 {len(numbers)} 个完整号码，批次 {batch["id"]}')


if __name__ == '__main__':
    main()
