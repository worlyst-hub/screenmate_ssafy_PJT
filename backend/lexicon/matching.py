import re
from collections import defaultdict

from .models import EasyTerm


def find_terms(text, limit=15):
    matches = []
    normalized_text = text.casefold()
    for term, alternative in EasyTerm.objects.values_list("term", "alternative"):
        if len(term) < 2 or term.casefold() not in normalized_text:
            continue
        match = re.search(r"(?<!\w)" + re.escape(term.casefold()) + r"(?!\w)", normalized_text)
        if match:
            matches.append((match.start(), term, alternative))

    ordered = sorted(matches, key=lambda item: (item[0], -len(item[1]), item[1], item[2]))
    return [{"term": term, "alternative": alternative} for _, term, alternative in ordered[:limit]]


def apply_unambiguous_terms(text, matches):
    options = defaultdict(set)
    for match in matches:
        options[match["term"]].add(match["alternative"])

    for term in sorted(options, key=len, reverse=True):
        alternatives = options[term]
        if len(alternatives) == 1:
            alternative = next(iter(alternatives))
            if len(alternative) <= 20 and not any(symbol in alternative for symbol in ",/;()"):
                text = re.sub(r"(?<!\w)" + re.escape(term) + r"(?!\w)", lambda _: alternative, text, flags=re.I)
    return text


def annotate_terms(text, entries):
    # 원문에서만 찾고 복합 용어가 짧은 용어와 겹치면 긴 쪽을 우선한다.
    options = defaultdict(list)
    folded = text.casefold()
    for term, alternative in entries:
        if len(term) >= 2 and term.casefold() in folded:
            options[term].append(alternative)
    if not options:
        return text, []
    terms = "|".join(re.escape(t) for t in sorted(options, key=len, reverse=True))
    particles = "은|는|이|가|을|를|에|에서|의|와|과|로|으로|도|만|부터|까지|에는|에서는|으로는|보다|처럼"
    pattern = rf"(?<!\w)({terms})(?=(?:{particles})?(?!\w))"
    lookup = {term.casefold(): term for term in options}
    matches = {}

    def explain(match):
        word = match.group()
        term = lookup.get(word.casefold())
        if not term or term in matches:
            return word
        explanation = ", ".join(dict.fromkeys(options[term]))
        matches[term] = {"term": term, "alternative": explanation}
        return f"{word}({explanation})"

    result = re.sub(pattern, explain, text, flags=re.I)
    return result, list(matches.values())
