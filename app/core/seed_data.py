"""Neutral starter data seeded only when data/ is completely empty."""

from __future__ import annotations

from typing import Any

from .layout import settle_layout
from .graph import derive_view


def build_seed_bundle() -> dict[str, Any]:
    """Return initial nodes, chains, positions, chats, and practice sets."""
    now = "2026-12-05T08:00:00Z"

    chat_ev_id = "chat_expected_value"
    chat_la_id = "chat_linear_algebra"
    chat_net_id = "chat_http_layers"

    nodes: list[dict[str, Any]] = [
        # Cluster 1: Probability & Expectation
        {
            "id": "n_a10100000001",
            "name": "Sample mean",
            "statement": "The sample mean is the arithmetic average of observed draws from a distribution.",
            "aliases": ["Empirical average"],
            "provenance": [{"chatId": chat_ev_id, "messageId": "m2"}],
            "createdAt": now,
        },
        {
            "id": "n_a10100000002",
            "name": "Linearity of expectation",
            "statement": "The expectation of a sum equals the sum of expectations, even when variables are dependent.",
            "aliases": ["E[X+Y] = E[X] + E[Y]"],
            "provenance": [{"chatId": chat_ev_id, "messageId": "m2"}],
            "createdAt": now,
        },
        {
            "id": "n_a10100000003",
            "name": "Unbiased estimator",
            "statement": "An estimator is unbiased when its expected value over repeated sampling equals the true parameter.",
            "aliases": ["Zero bias"],
            "provenance": [{"chatId": chat_ev_id, "messageId": "m2"}],
            "createdAt": now,
        },
        {
            "id": "n_a10100000004",
            "name": "Sampling variance",
            "statement": "Random sampling variance measures how widely individual estimates scatter around their mean.",
            "aliases": ["Estimator variance"],
            "provenance": [{"chatId": chat_ev_id, "messageId": "m2"}],
            "createdAt": now,
        },
        {
            "id": "n_a10100000005",
            "name": "Batch averaging",
            "statement": "Averaging N independent observations divides estimator variance by N.",
            "aliases": ["Var(mean) = sigma^2 / N"],
            "provenance": [{"chatId": chat_ev_id, "messageId": "m2"}],
            "createdAt": now,
        },
        {
            "id": "n_a10100000006",
            "name": "Law of large numbers",
            "statement": "As sample size grows, the sample average converges toward the true expected value.",
            "aliases": ["LLN"],
            "provenance": [{"chatId": chat_ev_id, "messageId": "m2"}],
            "createdAt": now,
        },

        # Cluster 2: Linear Algebra Foundations
        {
            "id": "n_b20200000001",
            "name": "Vector space",
            "statement": "A vector space is closed under vector addition and scalar multiplication.",
            "aliases": ["Linear space"],
            "provenance": [{"chatId": chat_la_id, "messageId": "la1"}],
            "createdAt": now,
        },
        {
            "id": "n_b20200000002",
            "name": "Linear map",
            "statement": "A linear transformation preserves vector addition and scalar scaling.",
            "aliases": ["Linear operator"],
            "provenance": [{"chatId": chat_la_id, "messageId": "la1"}],
            "createdAt": now,
        },
        {
            "id": "n_b20200000003",
            "name": "Matrix representation",
            "statement": "Given a basis, every finite-dimensional linear map corresponds uniquely to a matrix.",
            "aliases": ["Basis matrix"],
            "provenance": [{"chatId": chat_la_id, "messageId": "la1"}],
            "createdAt": now,
        },
        {
            "id": "n_b20200000004",
            "name": "Eigenvector",
            "statement": "An eigenvector keeps its direction under a linear map and scales only by its eigenvalue.",
            "aliases": ["Characteristic vector"],
            "provenance": [{"chatId": chat_la_id, "messageId": "la1"}],
            "createdAt": now,
        },
        {
            "id": "n_b20200000005",
            "name": "Spectral decomposition",
            "statement": "Symmetric matrices admit an orthogonal eigenbasis that decouples quadratic forms.",
            "aliases": ["Orthogonal diagonalization"],
            "provenance": [{"chatId": chat_la_id, "messageId": "la1"}],
            "createdAt": now,
        },
        {
            "id": "n_b20200000006",
            "name": "Condition number",
            "statement": "The ratio of largest to smallest singular value bounds sensitivity to input perturbations.",
            "aliases": ["Kappa"],
            "provenance": [{"chatId": chat_la_id, "messageId": "la1"}],
            "createdAt": now,
        },

        # Cluster 3: HTTP & Network Layers
        {
            "id": "n_c30300000001",
            "name": "Packet switching",
            "statement": "Networks split messages into bounded packets that traverse shared links independently.",
            "aliases": ["Packetized transport"],
            "provenance": [{"chatId": chat_net_id, "messageId": "net1"}],
            "createdAt": now,
        },
        {
            "id": "n_c30300000002",
            "name": "TCP reliability",
            "statement": "Sequence numbers, acknowledgments, and retransmissions recover lost packets in order.",
            "aliases": ["Reliable byte stream"],
            "provenance": [{"chatId": chat_net_id, "messageId": "net1"}],
            "createdAt": now,
        },
        {
            "id": "n_c30300000003",
            "name": "TLS handshake",
            "statement": "Asymmetric key exchange authenticates peers and establishes symmetric session keys.",
            "aliases": ["Encrypted transport"],
            "provenance": [{"chatId": chat_net_id, "messageId": "net1"}],
            "createdAt": now,
        },
        {
            "id": "n_c30300000004",
            "name": "Stateless HTTP",
            "statement": "Each HTTP request carries the full context required by the server to route and authorize it.",
            "aliases": ["Request-response statelessness"],
            "provenance": [{"chatId": chat_net_id, "messageId": "net1"}],
            "createdAt": now,
        },
        {
            "id": "n_c30300000005",
            "name": "Idempotent method",
            "statement": "Repeating an idempotent HTTP request leaves server state identical to executing it once.",
            "aliases": ["Safe retry semantics"],
            "provenance": [{"chatId": chat_net_id, "messageId": "net1"}],
            "createdAt": now,
        },
        {
            "id": "n_c30300000006",
            "name": "Retry backoff",
            "statement": "Exponential backoff with jitter prevents synchronized retry storms on overloaded servers.",
            "aliases": ["Jittered backoff"],
            "provenance": [{"chatId": chat_net_id, "messageId": "net1"}],
            "createdAt": now,
        },
    ]

    chains: list[dict[str, Any]] = [
        # Expected value chains
        {
            "id": "arg_a10100000001",
            "premises": ["n_a10100000001", "n_a10100000002"],
            "conclusion": "n_a10100000003",
            "provenance": [{"chatId": chat_ev_id, "messageId": "m2"}],
            "createdAt": now,
        },
        {
            "id": "arg_a10100000002",
            "premises": ["n_a10100000004"],
            "conclusion": "n_a10100000005",
            "provenance": [{"chatId": chat_ev_id, "messageId": "m2"}],
            "createdAt": now,
        },
        {
            "id": "arg_a10100000003",
            "premises": ["n_a10100000003", "n_a10100000005"],
            "conclusion": "n_a10100000006",
            "provenance": [{"chatId": chat_ev_id, "messageId": "m2"}],
            "createdAt": now,
        },
        # Linear algebra chains
        {
            "id": "arg_b20200000001",
            "premises": ["n_b20200000001", "n_b20200000002"],
            "conclusion": "n_b20200000003",
            "provenance": [{"chatId": chat_la_id, "messageId": "la1"}],
            "createdAt": now,
        },
        {
            "id": "arg_b20200000002",
            "premises": ["n_b20200000002"],
            "conclusion": "n_b20200000004",
            "provenance": [{"chatId": chat_la_id, "messageId": "la1"}],
            "createdAt": now,
        },
        {
            "id": "arg_b20200000003",
            "premises": ["n_b20200000003", "n_b20200000004"],
            "conclusion": "n_b20200000005",
            "provenance": [{"chatId": chat_la_id, "messageId": "la1"}],
            "createdAt": now,
        },
        {
            "id": "arg_b20200000004",
            "premises": ["n_b20200000005"],
            "conclusion": "n_b20200000006",
            "provenance": [{"chatId": chat_la_id, "messageId": "la1"}],
            "createdAt": now,
        },
        # HTTP & Network chains
        {
            "id": "arg_c30300000001",
            "premises": ["n_c30300000001"],
            "conclusion": "n_c30300000002",
            "provenance": [{"chatId": chat_net_id, "messageId": "net1"}],
            "createdAt": now,
        },
        {
            "id": "arg_c30300000002",
            "premises": ["n_c30300000002"],
            "conclusion": "n_c30300000003",
            "provenance": [{"chatId": chat_net_id, "messageId": "net1"}],
            "createdAt": now,
        },
        {
            "id": "arg_c30300000003",
            "premises": ["n_c30300000003", "n_c30300000004"],
            "conclusion": "n_c30300000005",
            "provenance": [{"chatId": chat_net_id, "messageId": "net1"}],
            "createdAt": now,
        },
        {
            "id": "arg_c30300000004",
            "premises": ["n_c30300000005"],
            "conclusion": "n_c30300000006",
            "provenance": [{"chatId": chat_net_id, "messageId": "net1"}],
            "createdAt": now,
        },
        # Cross-domain bridge: Probability + Linear Algebra -> numerical conditioning
        {
            "id": "arg_d40400000001",
            "premises": ["n_a10100000004", "n_b20200000005"],
            "conclusion": "n_b20200000006",
            "provenance": [{"chatId": chat_la_id, "messageId": "la1"}],
            "createdAt": now,
        },
    ]

    chats: list[dict[str, Any]] = [
        {
            "id": chat_ev_id,
            "title": "Expected Value & Estimators",
            "kind": "teach",
            "createdAt": now,
            "updatedAt": now,
            "agyConversationId": None,
            "repoPath": "",
            "settings": {"model": {"provider": "antigravity-cli", "id": "gemini-4-neon-high"}, "thinkingLevel": "high"},
            "usage": {"inputTokens": 4200, "outputTokens": 680},
            "planTree": {
                "version": 1,
                "nodes": [
                    {"id": "avg-def", "title": "Sample average as random variable"},
                    {"id": "lin-exp", "title": "Linearity of expectation"},
                    {"id": "unbiased", "title": "Unbiased vs accurate"},
                    {"id": "variance", "title": "Variance of a uniform draw"},
                    {"id": "batch-var", "title": "Batch averaging shrinks spread"},
                    {"id": "lln", "title": "Convergence in probability"},
                ],
                "edges": [
                    {"from": "avg-def", "to": "lin-exp"},
                    {"from": "lin-exp", "to": "unbiased"},
                    {"from": "avg-def", "to": "variance"},
                    {"from": "variance", "to": "batch-var"},
                    {"from": "unbiased", "to": "lln"},
                    {"from": "batch-var", "to": "lln"},
                ],
            },
            "messages": [
                {
                    "id": "m0",
                    "role": "user",
                    "createdAt": "08:00",
                    "parts": [
                        {
                            "type": "text",
                            "text": "I want to understand why sampling a small batch gives an unbiased estimate even when individual samples are noisy.",
                        }
                    ],
                },
                {
                    "id": "m1",
                    "role": "assistant",
                    "createdAt": "08:01",
                    "parts": [
                        {
                            "type": "text",
                            "text": "Your goal is clear: distinguish **expected value** (bias) from **sample spread** (variance). Let's map out a 6-step path starting from the definition of an empirical average and building up to why batch averaging reduces variance.",
                        },
                        {
                            "type": "tool-probe_done",
                            "toolCallId": "call_probe_1",
                            "state": "output-available",
                            "input": {
                                "goal": "Understand unbiased estimation vs sampling variance",
                                "strands": [{"name": "Probability", "floor": "averages", "ceiling": "estimator variance"}],
                            },
                            "output": {"ok": True},
                        },
                    ],
                },
                {
                    "id": "m2",
                    "role": "assistant",
                    "createdAt": "08:02",
                    "parts": [
                        {
                            "type": "text",
                            "text": (
                                "Consider a population of N measurements $x_1, ..., x_N$ with full mean:\n\n"
                                "$$\\mu = \\frac{1}{N} \\sum_{i=1}^{N} x_i$$\n\n"
                                "Pick one index I uniformly at random from {1, ..., N} and form the single-sample estimate $\\hat{\\mu} = x_I$. Each index occurs with probability 1/N, so:\n\n"
                                "$$\\mathbb{E}[\\hat{\\mu}] = \\sum_{i=1}^{N} \\frac{1}{N} x_i = \\mu$$\n\n"
                                "> **Unbiased:** the estimator's expectation equals the quantity we want to estimate. It does **not** mean each individual draw is accurate.\n\n"
                                "For example, suppose two measurements are -2 and +6. Their true mean is 2. Uniform sampling returns either -2 or +6, so every single draw is off by 4, yet:\n\n"
                                "$$\\mathbb{E}[\\hat{\\mu}] = \\frac{1}{2}(-2) + \\frac{1}{2}(6) = 2$$\n\n"
                                "The individual errors are -4 and +4: they cancel **on average**. Random error and systematic bias are different mechanisms."
                            ),
                        },
                        {
                            "type": "tool-quiz",
                            "toolCallId": "call_quiz_seed_1",
                            "state": "input-available",
                            "input": {
                                "nodeId": "unbiased",
                                "kind": "PREDICTION",
                                "question": "Suppose we average B independent uniform draws instead of 1 draw. What changes in expectation and variance?",
                                "options": [
                                    {"label": "There is no expectation here because the measurements are fixed numbers.", "value": "no_exp"},
                                    {"label": "Averaging B draws introduces a subtle downward bias as B increases.", "value": "biased"},
                                    {"label": "Expectation stays equal to the true mean, while variance shrinks by a factor of B.", "value": "unbiased_shrinks"},
                                ],
                                "correctAnswer": "unbiased_shrinks",
                                "explanation": "By linearity of expectation, E[mean] = mu remains exact; independent errors scale variance by 1/B.",
                            },
                        },
                    ],
                },
            ],
        },
        {
            "id": chat_la_id,
            "title": "Linear Algebra Foundations",
            "kind": "teach",
            "createdAt": "2026-12-04T14:00:00Z",
            "updatedAt": "2026-12-04T14:30:00Z",
            "agyConversationId": None,
            "repoPath": "",
            "settings": {"model": {"provider": "antigravity-cli", "id": "gemini-4-neon-high"}, "thinkingLevel": "medium"},
            "usage": {"inputTokens": 3100, "outputTokens": 520},
            "planTree": {
                "version": 1,
                "nodes": [
                    {"id": "vec-space", "title": "Vector spaces & linear maps"},
                    {"id": "eig", "title": "Eigenvectors as invariant axes"},
                    {"id": "spec", "title": "Spectral decomposition"},
                ],
                "edges": [
                    {"from": "vec-space", "to": "eig"},
                    {"from": "eig", "to": "spec"},
                ],
            },
            "messages": [
                {
                    "id": "la0",
                    "role": "user",
                    "createdAt": "14:00",
                    "parts": [{"type": "text", "text": "Why do symmetric matrices always decouple along perpendicular axes?"}],
                },
                {
                    "id": "la1",
                    "role": "assistant",
                    "createdAt": "14:02",
                    "parts": [
                        {
                            "type": "text",
                            "text": "Every finite-dimensional linear map becomes a concrete matrix once you fix a basis. In an arbitrary basis, coordinates mix together; in an orthogonal eigenbasis, each axis simply scales independently by its eigenvalue.",
                        },
                        {
                            "type": "tool-probe_done",
                            "toolCallId": "call_la_probe",
                            "state": "output-available",
                            "input": {"goal": "Understand spectral theorem intuition"},
                            "output": {"ok": True},
                        },
                    ],
                },
            ],
        },
        {
            "id": chat_net_id,
            "title": "HTTP & Network Layers",
            "kind": "teach",
            "createdAt": "2026-12-03T10:00:00Z",
            "updatedAt": "2026-12-03T10:20:00Z",
            "agyConversationId": None,
            "repoPath": "",
            "settings": {"model": {"provider": "antigravity-cli", "id": "gemini-4-neon-high"}, "thinkingLevel": "medium"},
            "usage": {"inputTokens": 2400, "outputTokens": 410},
            "planTree": {"nodes": [], "edges": [], "version": 0},
            "messages": [
                {
                    "id": "net0",
                    "role": "user",
                    "createdAt": "10:00",
                    "parts": [{"type": "text", "text": "How do TCP reliability and HTTP idempotency interact during retries?"}],
                },
                {
                    "id": "net1",
                    "role": "assistant",
                    "createdAt": "10:02",
                    "parts": [
                        {
                            "type": "text",
                            "text": "TCP recovers packet drops inside a single connection, whereas HTTP idempotency protects application state when an entire request must be retried across a broken connection.",
                        }
                    ],
                },
            ],
        },
    ]

    source_titles = {c["id"]: c["title"] for c in chats}
    view = derive_view(nodes, chains, source_titles)
    positions = settle_layout(view["nodes"], view["edges"], view["clusters"], existing_positions=None, iterations=180)

    return {
        "nodes": nodes,
        "chains": chains,
        "positions": positions,
        "chats": chats,
    }
