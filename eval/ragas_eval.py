"""RAGAS evaluation of the RAG answers (course spec: RAGAS or DeepEval).

Reads a results file written by `npm run eval -- rag ...` (it stores the question,
the system answer, the retrieved chunk texts and the reference answer for each
golden question) and scores the answerable items with RAGAS:

  faithfulness        share of answer claims supported by the retrieved context
  answer_relevancy    how directly the answer addresses the question (embeddings)
  context_precision   whether relevant chunks are ranked high (uses the reference)
  context_recall      share of the reference answer covered by the context

Judge model and embeddings come from the same OpenAI-compatible gateway as the app
(OPENAI_BASE_URL / OPENAI_API_KEY / OPENAI_MODEL in .env). Keys are read from the
environment only and never written to the output.

Usage (from ciso-platform/):
  pip install ragas==0.4.4 langchain-openai
  python eval/ragas_eval.py eval/results/rag-real-v5-B.json --label real-v5-B
Writes eval/results/ragas-<label>.json and .md
"""
import argparse
import json
import os
import statistics
import sys
import warnings
from pathlib import Path

warnings.filterwarnings("ignore")


def load_env(path=".env"):
    if not Path(path).exists():
        return
    for line in Path(path).read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip().strip('"'))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("results")
    ap.add_argument("--label", required=True)
    ap.add_argument("--embedding-model", default="text-embedding-3-small")
    a = ap.parse_args()
    load_env()
    key, base = os.environ.get("OPENAI_API_KEY"), os.environ.get("OPENAI_BASE_URL", "https://api.openai.com/v1")
    model = os.environ.get("OPENAI_MODEL", "gpt-4o-mini")
    if not key:
        sys.exit("OPENAI_API_KEY is not set (put it in .env); refusing to run.")

    from langchain_openai import ChatOpenAI, OpenAIEmbeddings
    from ragas import EvaluationDataset, evaluate
    from ragas.embeddings import LangchainEmbeddingsWrapper
    from ragas.llms import LangchainLLMWrapper
    from ragas.metrics import answer_relevancy, context_precision, context_recall, faithfulness
    from ragas.run_config import RunConfig

    rows = [r for r in json.loads(Path(a.results).read_text(encoding="utf-8"))["rows"] if "contextRecall" in r]
    if not rows or "contexts" not in rows[0]:
        sys.exit("Results file has no saved contexts; re-run the rag suite with the current scripts/eval.ts.")
    samples = [{"user_input": r["question"], "response": r["answer"], "retrieved_contexts": r["contexts"] or [""], "reference": r["reference"]} for r in rows]

    llm = LangchainLLMWrapper(ChatOpenAI(model=model, base_url=base, api_key=key, temperature=0))
    emb = LangchainEmbeddingsWrapper(OpenAIEmbeddings(model=a.embedding_model, base_url=base, api_key=key, check_embedding_ctx_length=False))
    metrics = [faithfulness, answer_relevancy, context_precision, context_recall]
    res = evaluate(EvaluationDataset.from_list(samples), metrics=metrics, llm=llm, embeddings=emb,
                   run_config=RunConfig(max_workers=4, timeout=180), show_progress=False)
    df = res.to_pandas()
    names = ["faithfulness", "answer_relevancy", "context_precision", "context_recall"]

    per = []
    for r, (_, d) in zip(rows, df.iterrows()):
        per.append({"id": r["id"], **{n: (None if d.get(n) != d.get(n) else float(d.get(n))) for n in names}})
    agg = {n: statistics.mean([p[n] for p in per if p[n] is not None]) if any(p[n] is not None for p in per) else None for n in names}
    agg["n"] = len(per)
    agg["scored"] = {n: sum(p[n] is not None for p in per) for n in names}
    agg["judge_model"] = model
    agg["embedding_model"] = a.embedding_model
    agg["source"] = a.results

    out = Path("eval/results")
    (out / f"ragas-{a.label}.json").write_text(json.dumps({"aggregate": agg, "rows": per}, indent=1), encoding="utf-8")
    pct = lambda v: "–" if v is None else f"{v * 100:.1f}%"
    md = [f"# RAGAS evaluation: {a.label}", "",
          f"> RAGAS {__import__('ragas').__version__}, judge {model}, embeddings {a.embedding_model}, {len(per)} answerable golden questions from `{a.results}`. Items the judge could not score are left out of the mean (counts below).", "",
          "| Metric | Mean | Items scored |", "|---|---|---|"]
    md += [f"| {n} | {pct(agg[n])} | {agg['scored'][n]}/{len(per)} |" for n in names]
    md += ["", "| ID | Faithfulness | Answer relevancy | Context precision | Context recall |", "|---|---|---|---|---|"]
    md += [f"| {p['id']} | {pct(p['faithfulness'])} | {pct(p['answer_relevancy'])} | {pct(p['context_precision'])} | {pct(p['context_recall'])} |" for p in per]
    (out / f"ragas-{a.label}.md").write_text("\n".join(md) + "\n", encoding="utf-8")
    print("\n".join(md[:10]))


if __name__ == "__main__":
    main()
