"""Apaga do bucket R2 apenas os objetos SEM prefixo (tiles antigos na raiz: 0/..., 1/..., meta.json).

Objetos dentro de uma pasta com nome (ex.: arena/...) são preservados, desde que o nome da pasta
NÃO seja um número. Por padrão apenas lista; para apagar de verdade use --yes.

Variáveis: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET (padrão: megafoto-tiles)

Uso:
  .venv/bin/python scripts/cleanup_root_tiles.py          # só mostra o que seria apagado
  .venv/bin/python scripts/cleanup_root_tiles.py --yes    # apaga
"""
import argparse
import os
import sys

import boto3
from botocore.config import Config


def require_env(name: str) -> str:
    value = os.environ.get(name, "").strip()
    if not value:
        sys.exit(f"Erro: defina a variável de ambiente {name}.")
    return value


def is_root_tile(key: str) -> bool:
    """Tile antigo na raiz: 'meta.json' ou primeiro segmento numérico (nível de zoom)."""
    first = key.split("/", 1)[0]
    return key == "meta.json" or first.isdigit()


def main() -> None:
    parser = argparse.ArgumentParser(description="Remove tiles antigos da raiz do bucket R2.")
    parser.add_argument("--yes", action="store_true", help="apaga de verdade (sem isso, só lista)")
    args = parser.parse_args()

    account = require_env("R2_ACCOUNT_ID")
    bucket = os.environ.get("R2_BUCKET", "megafoto-tiles").strip()
    s3 = boto3.client(
        "s3",
        endpoint_url=f"https://{account}.r2.cloudflarestorage.com",
        aws_access_key_id=require_env("R2_ACCESS_KEY_ID"),
        aws_secret_access_key=require_env("R2_SECRET_ACCESS_KEY"),
        region_name="auto",
        config=Config(retries={"max_attempts": 5, "mode": "standard"}),
    )

    to_delete: list[str] = []
    kept = 0
    for page in s3.get_paginator("list_objects_v2").paginate(Bucket=bucket):
        for obj in page.get("Contents", []):
            if is_root_tile(obj["Key"]):
                to_delete.append(obj["Key"])
            else:
                kept += 1

    print(f"{len(to_delete)} objetos da raiz a apagar, {kept} objetos preservados (com prefixo).")
    if kept == 0:
        sys.exit("Nada com prefixo no bucket: faça o upload com --prefix antes de limpar. Abortando.")
    if not args.yes:
        print("Simulação: nada foi apagado. Use --yes para apagar.")
        return

    deleted = 0
    for i in range(0, len(to_delete), 1000):
        batch = to_delete[i : i + 1000]
        s3.delete_objects(Bucket=bucket, Delete={"Objects": [{"Key": k} for k in batch], "Quiet": True})
        deleted += len(batch)
        print(f"{deleted}/{len(to_delete)} apagados")


if __name__ == "__main__":
    main()
