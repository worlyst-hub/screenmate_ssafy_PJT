import re
from collections import defaultdict

from .models import EasyTerm


def find_terms(text, limit=15):
    matches = []
    normalized_text = text.casefold()
    for term, alternative in EasyTerm.objects.values_list("term", "alternative"):
        if len(term) < 2:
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
