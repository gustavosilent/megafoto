"""Envia photos/tiles para um bucket Cloudflare R2 (API S3). Pode ser interrompido e reexecutado: pula o que já existe.

Variáveis de ambiente (não coloque chaves no código nem no git):
  R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY
  R2_BUCKET (opcional, padrão: megafoto-tiles)

Uso:
  python scripts/upload_tiles.py --prefix arena --dry-run   # só conta, não envia
  python scripts/upload_tiles.py --prefix arena
  python scripts/upload_tiles.py --prefix outra-foto --source photos/outra-foto/tiles

Cada foto deve usar um --prefix próprio (ex.: arena, estadio2) para não sobrescrever outra no bucket.
A URL base no Vercel fica: https://<bucket-publico>/<prefix>
"""
import argparse
import os
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed

import boto3
from botocore.config import Config

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
TILES_DIR = os.path.normpath(os.path.join(SCRIPT_DIR, "../photos/tiles"))


def require_env(name: str) -> str:
    value = os.environ.get(name, "").strip()
    if not value:
        sys.exit(f"Erro: defina a variável de ambiente {name}.")
    return value


def main() -> None:
    parser = argparse.ArgumentParser(description="Upload de tiles para o Cloudflare R2.")
    parser.add_argument("--prefix", required=True, help="pasta no bucket para esta foto (ex.: arena)")
    parser.add_argument("--source", default=TILES_DIR, help="pasta local dos tiles (padrão: photos/tiles)")
    parser.add_argument("--dry-run", action="store_true", help="apenas lista o que seria enviado")
    parser.add_argument("--workers", type=int, default=32, help="uploads em paralelo (padrão: 32)")
    args = parser.parse_args()

    account = require_env("R2_ACCOUNT_ID")
    key_id = require_env("R2_ACCESS_KEY_ID")
    secret = require_env("R2_SECRET_ACCESS_KEY")
    bucket = os.environ.get("R2_BUCKET", "megafoto-tiles").strip()

    prefix = args.prefix.strip("/")
    if not prefix:
        sys.exit("Erro: --prefix não pode ser vazio.")
    source = os.path.abspath(args.source)
    if not os.path.isdir(source):
        sys.exit(f"Erro: pasta {source} não encontrada.")

    s3 = boto3.client(
        "s3",
        endpoint_url=f"https://{account}.r2.cloudflarestorage.com",
        aws_access_key_id=key_id,
        aws_secret_access_key=secret,
        region_name="auto",
        config=Config(retries={"max_attempts": 5, "mode": "standard"}, max_pool_connections=args.workers),
    )

    # Testa credenciais e acesso ao bucket antes de começar.
    try:
        s3.list_objects_v2(Bucket=bucket, MaxKeys=1)
    except Exception as exc:  # noqa: BLE001
        sys.exit(f"Erro ao acessar o bucket '{bucket}': {exc}")

    print("Listando objetos já enviados...")
    remote: dict[str, int] = {}
    for page in s3.get_paginator("list_objects_v2").paginate(Bucket=bucket, Prefix=prefix + "/"):
        for obj in page.get("Contents", []):
            remote[obj["Key"]] = obj["Size"]
    print(f"{len(remote)} objetos já no bucket.")

    pending: list[tuple[str, str, int]] = []
    total = 0
    for root, _, files in os.walk(source):
        for name in files:
            if name.startswith("."):
                continue
            path = os.path.join(root, name)
            key = f"{prefix}/" + os.path.relpath(path, source).replace(os.sep, "/")
            size = os.path.getsize(path)
            total += 1
            if remote.get(key) != size:
                pending.append((path, key, size))

    print(f"{total} arquivos locais, {len(pending)} a enviar.")
    if args.dry_run or not pending:
        return

    def upload(item: tuple[str, str, int]) -> str:
        path, key, _ = item
        content_type = "application/json" if key.endswith(".json") else "image/jpeg"
        s3.upload_file(
            path,
            bucket,
            key,
            ExtraArgs={"ContentType": content_type, "CacheControl": "public, max-age=31536000, immutable"},
        )
        return key

    done = failed = 0
    with ThreadPoolExecutor(max_workers=args.workers) as pool:
        futures = {pool.submit(upload, item): item for item in pending}
        for fut in as_completed(futures):
            try:
                fut.result()
                done += 1
            except Exception as exc:  # noqa: BLE001
                failed += 1
                print(f"FALHOU {futures[fut][1]}: {exc}")
            if (done + failed) % 500 == 0:
                print(f"{done + failed}/{len(pending)} (falhas: {failed})")

    print(f"Concluído: {done} enviados, {failed} falhas. Reexecute para tentar as falhas novamente.")
    meta_file = os.path.join(source, "meta.json")
    if os.path.isfile(meta_file):
        with open(meta_file, "r", encoding="utf-8") as mf:
            print(f"Metadados da foto (cadastre no Admin do jogo com --prefix {prefix}): {mf.read().strip()}")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
