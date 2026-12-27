"""Automated documentation updater powered by Amazon Bedrock (Converse API)."""

from datetime import datetime, timezone
import os
from pathlib import Path
import sys

SOURCE_FILES = [
    "docs/00-arquitetura.md",
    "docs/03-api-contracts.md",
    "docs/referencia/funcoes-e-libs.md",
    "docs/17-cicd-github-actions-arquitetura.md",
    "docs/18-alexa-bridge-sem-lambda.md",
    "docs/referencia/verify.md",
]
TARGET_FILE = Path("docs/referencia/ai-architecture-digest.md")


def load_context() -> str:
    chunks: list[str] = []
    for rel in SOURCE_FILES:
        p = Path(rel)
        if p.exists():
            text = p.read_text(encoding="utf-8")[:12000]
            chunks.append(f"### FILE: {rel}\n{text}")
    return "\n\n---\n\n".join(chunks)


def main() -> int:
    if not (os.environ.get("AWS_ACCESS_KEY_ID") or os.environ.get("AWS_WEB_IDENTITY_TOKEN_FILE")):
        print("AWS credentials not configured; skipping Amazon Bedrock doc refresh.")
        return 0

    import boto3

    region = os.environ.get("AWS_REGION", "us-east-2")
    model_id = os.environ.get("BEDROCK_MODEL_ID", "us.amazon.nova-pro-v1:0")
    client = boto3.client("bedrock-runtime", region_name=region)

    context = load_context()
    prompt = (
        "Você é o arquiteto principal do projeto Argos (hub de segurança residencial multi-câmeras). "
        "Com base exclusivamente na documentação técnica abaixo, gere um documento Markdown em português "
        "para a página `Digest Arquitetural Automático (Amazon Bedrock)` do VitePress contendo:\n"
        "1. Resumo executivo da arquitetura atual (Frontend Angular 21, .NET 9 Cloud Run, Python ARM64 + go2rtc, AWS Rekognition/Bedrock, Scrypted HomeKit/Alexa).\n"
        "2. Um diagrama Mermaid `flowchart LR` atualizado das fronteiras e fluxos de dados.\n"
        "3. Tabela das principais funções, portas/adaptadores e bibliotecas usadas e o porquê de cada escolha.\n"
        "4. Estado atual de qualidade, testes e CI/CD.\n"
        "Responda apenas com o Markdown final começando por `# Digest Arquitetural Automático (Amazon Bedrock)`.\n\n"
        f"{context}"
    )

    response = client.converse(
        modelId=model_id,
        messages=[{"role": "user", "content": [{"text": prompt}]}],
        inferenceConfig={"maxTokens": 3000, "temperature": 0.2},
    )

    parts = response["output"]["message"]["content"]
    generated = "".join(part.get("text", "") for part in parts).strip()
    if not generated.startswith("#"):
        print("Unexpected Bedrock response format; keeping existing digest.", file=sys.stderr)
        return 0

    stamp = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    footer = f"\n\n---\n*Atualizado automaticamente via Amazon Bedrock (`{model_id}`) em {stamp}.*\n"
    TARGET_FILE.write_text(generated + footer, encoding="utf-8")
    print(f"Updated {TARGET_FILE} using Amazon Bedrock ({model_id}).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
