import math
import os
import shutil
from PIL import Image

TILE_SIZE = 256
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
INPUT_IMAGE = os.path.normpath(os.path.join(SCRIPT_DIR, "../public/arena.jpg"))
OUTPUT_DIR = os.path.normpath(os.path.join(SCRIPT_DIR, "../public/tiles"))


def generate_xyz_tiles() -> None:
    Image.MAX_IMAGE_PIXELS = None

    if not os.path.exists(INPUT_IMAGE):
        print(f"Erro: Imagem {INPUT_IMAGE} não encontrada.")
        return

    if os.path.exists(OUTPUT_DIR):
        shutil.rmtree(OUTPUT_DIR)
    os.makedirs(OUTPUT_DIR, exist_ok=True)

    with Image.open(INPUT_IMAGE) as src:
        img = src.convert("RGB")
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
                tile_dir = os.path.join(OUTPUT_DIR, str(z), str(x))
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

        print(f"Concluído: {total_tiles} tiles XYZ gerados em {OUTPUT_DIR}.")


if __name__ == "__main__":
    generate_xyz_tiles()
