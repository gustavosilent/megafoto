import argparse
import glob
import json
import math
import os
import shutil
from PIL import Image, ImageOps

TILE_SIZE = 256
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PHOTOS_DIR = os.path.normpath(os.path.join(SCRIPT_DIR, "../photos"))
OUTPUT_DIR = os.path.join(PHOTOS_DIR, "tiles")


def default_input() -> str:
    """Primeira imagem encontrada em photos/ (tif, tiff, jpg, jpeg, png)."""
    for ext in ("tif", "tiff", "jpg", "jpeg", "png"):
        found = sorted(glob.glob(os.path.join(PHOTOS_DIR, f"*.{ext}")))
        if found:
            return found[0]
    return os.path.join(PHOTOS_DIR, "arena.tif")


def to_rgb(src: Image.Image) -> Image.Image:
    """Normaliza qualquer modo do Pillow (TIFF incluso) para RGB de 8 bits."""
    # TIFF multipágina: usa apenas o primeiro quadro.
    src.seek(0)
    img = ImageOps.exif_transpose(src)

    # Profundidade de 16/32 bits ou float: reescala o intervalo para 8 bits em vez de truncar.
    if img.mode in ("I;16", "I;16L", "I;16B", "I;16N"):
        img = img.point(lambda v: v * (1 / 256)).convert("L")
    elif img.mode in ("I", "F"):
        lo, hi = img.getextrema()
        span = (hi - lo) or 1
        img = img.point(lambda v: (v - lo) * (255 / span)).convert("L")

    # Transparência: achata sobre fundo branco em vez de virar preto.
    if img.mode in ("RGBA", "LA", "PA") or (img.mode == "P" and "transparency" in img.info):
        rgba = img.convert("RGBA")
        background = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
        img = Image.alpha_composite(background, rgba)

    return img.convert("RGB")


def generate_xyz_tiles(input_image: str, output_dir: str = OUTPUT_DIR) -> None:
    Image.MAX_IMAGE_PIXELS = None

    if not os.path.exists(input_image):
        print(f"Erro: Imagem {input_image} não encontrada.")
        return

    # Decodifica antes de apagar a saída: se o arquivo for inválido, os tiles atuais são preservados.
    with Image.open(input_image) as src:
        img = to_rgb(src)

    if os.path.exists(output_dir):
        shutil.rmtree(output_dir)
    os.makedirs(output_dir, exist_ok=True)

    # Lido por nuxt.config.ts para saber as dimensões originais sem precisar da imagem.
    with open(os.path.join(output_dir, "meta.json"), "w") as meta:
        json.dump({"width": img.size[0], "height": img.size[1], "tileSize": TILE_SIZE}, meta)

    w, h = img.size

    # Nível máximo onde a imagem inteira cabe em até TILE_SIZE no nível 0, dobrando a cada nível.
    max_dim = max(w, h)
    max_zoom = max(0, math.ceil(math.log2(max_dim / TILE_SIZE)))

    total_tiles = 0
    for z in range(max_zoom + 1):
        scale = 1 / (2 ** (max_zoom - z))
        new_w = max(1, int(w * scale))
        new_h = max(1, int(h * scale))

        resized_img = img.resize((new_w, new_h), Image.Resampling.LANCZOS)

        cols = math.ceil(new_w / TILE_SIZE)
        rows = math.ceil(new_h / TILE_SIZE)

        for x in range(cols):
            tile_dir = os.path.join(output_dir, str(z), str(x))
            os.makedirs(tile_dir, exist_ok=True)

            for y in range(rows):
                left = x * TILE_SIZE
                upper = y * TILE_SIZE
                right = min(left + TILE_SIZE, new_w)
                lower = min(upper + TILE_SIZE, new_h)

                # Preserva exatamente o tamanho recortado nas bordas para o wrapHorizontal do OSD não gerar faixa preta.
                cropped = resized_img.crop((left, upper, right, lower))
                cropped.save(os.path.join(tile_dir, f"{y}.jpg"), "JPEG", quality=88, optimize=True)
                total_tiles += 1

        print(f"Zoom level {z} ({new_w}x{new_h} -> {cols}x{rows} tiles) gerado com sucesso.")

    print(f"Concluído: {total_tiles} tiles XYZ gerados em {output_dir}.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Gera tiles XYZ (JPEG) a partir de uma imagem (JPG, PNG, TIFF...).")
    parser.add_argument("input", nargs="?", default=None, help="imagem de entrada (padrão: primeira imagem em photos/)")
    parser.add_argument("-o", "--output", default=OUTPUT_DIR, help="pasta de saída (padrão: photos/tiles)")
    args = parser.parse_args()
    generate_xyz_tiles(args.input or default_input(), args.output)
