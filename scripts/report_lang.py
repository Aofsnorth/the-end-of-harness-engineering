"""Select report language. English is the default; Indonesian stays available."""

DEFAULT_LANG = "en"
LANGUAGES = ("en", "id")


def add_argument(parser):
    parser.add_argument("--lang", choices=LANGUAGES, default=DEFAULT_LANG,
                        help="Report language (default: en)")
    return parser


def template(root, name, lang=DEFAULT_LANG):
    if lang not in LANGUAGES:
        raise ValueError("Unsupported report language")
    filename = name + ".qmd" if lang == "en" else name + ".id.qmd"
    return root / "reports" / filename
