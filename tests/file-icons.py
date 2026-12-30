"""Compare displayed icon pixels with Thunar, excluding labels and focus rings."""
from pathlib import Path
import sys
from PIL import Image, ImageChops, ImageStat

root = Path(sys.argv[1])
reference, actual = [Image.open(root / f'{name}.png').convert('RGB')
                     for name in ('reference', 'actual')]
for i, name in enumerate(('Folder', 'Shortcut', 'PDF', 'Text', 'HTML', 'Script')):
    x = 239 + i * 136
    def extract(image):
        tile = image.crop((x - 51, 74, x + 51, 140))
        bg = Image.new('RGB', tile.size, tile.getpixel((0, 0)))
        bounds = ImageChops.difference(tile, bg).getbbox()
        assert bounds, f'{name} is missing'
        return tile.crop(bounds), bounds
    expected, e = extract(reference)
    observed, o = extract(actual)
    print(name, e, o, flush=True)
    assert max(abs(a - b) for a, b in zip(e, o)) <= 2, name
    assert expected.size == observed.size, name
    error = ImageStat.Stat(ImageChops.difference(expected, observed)).mean
    assert max(error) < 3, (name, error)
