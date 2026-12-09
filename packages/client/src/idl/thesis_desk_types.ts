/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/thesis_desk.json`.
 */
export type ThesisDesk = {
  "address": "AjzWGi4nYPzy9VXFnpLnNRjdCriMjHo8vfBb9s3LxdxC",
  "metadata": {
    "name": "thesisDesk",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "Brier: agent-managed, oracle-marked perp books with trustless pm-AMM prediction markets"
  },
  "instructions": [
    {
      "name": "addArenaLeg",
      "docs": [
        "Create the leg market \"desk X wins?\" for `slot` and attach it to the group."
      ],
      "discriminator": [
        93,
        201,
        235,
        0,
        87,
        10,
        34,
        124
      ],
      "accounts": [
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "arena",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  97,
                  114,
                  101,
                  110,
                  97
                ]
              },
              {
                "kind": "account",
                "path": "arena.id",
                "account": "arena"
              }
            ]
          }
        },
        {
          "name": "desk"
        },
        {
          "name": "arenaAuth",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  97,
                  114,
                  101,
                  110,
                  97,
                  95,
                  97,
                  117,
                  116,
                  104
                ]
              },
              {
                "kind": "account",
                "path": "arena"
              }
            ]
          }
        },
        {
          "name": "groupMarket",
          "writable": true
        },
        {
          "name": "pmMarket",
          "writable": true
        },
        {
          "name": "collateralMint"
        },
        {
          "name": "yesMint",
          "writable": true
        },
        {
          "name": "noMint",
          "writable": true
        },
        {
          "name": "pmVault",
          "writable": true
        },
        {
          "name": "yesMetadata",
          "writable": true
        },
        {
          "name": "noMetadata",
          "writable": true
        },
        {
          "name": "tokenMetadataProgram",
          "address": "metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s"
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "rent",
          "address": "SysvarRent111111111111111111111111111111111"
        },
        {
          "name": "pmAmmProgram",
          "address": "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "slot",
          "type": "u8"
        },
        {
          "name": "marketId",
          "type": "u64"
        }
      ]
    },
    {
      "name": "addDesk",
      "docs": [
        "Register the next AI desk (index = desk_count)."
      ],
      "discriminator": [
        125,
        41,
        22,
        147,
        191,
        220,
        43,
        61
      ],
      "accounts": [
        {
          "name": "admin",
          "writable": true,
          "signer": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "desk",
          "writable": true
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "key",
          "type": "pubkey"
        },
        {
          "name": "name",
          "type": "string"
        },
        {
          "name": "model",
          "type": "string"
        }
      ]
    },
    {
      "name": "claimArenaFees",
      "docs": [
        "Forward the arena PDA's share of leg-market swap fees to the arena creator."
      ],
      "discriminator": [
        168,
        80,
        12,
        31,
        236,
        172,
        46,
        165
      ],
      "accounts": [
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "arena",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  97,
                  114,
                  101,
                  110,
                  97
                ]
              },
              {
                "kind": "account",
                "path": "arena.id",
                "account": "arena"
              }
            ]
          }
        },
        {
          "name": "arenaAuth",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  97,
                  114,
                  101,
                  110,
                  97,
                  95,
                  97,
                  117,
                  116,
                  104
                ]
              },
              {
                "kind": "account",
                "path": "arena"
              }
            ]
          }
        },
        {
          "name": "feeAta",
          "writable": true
        },
        {
          "name": "creatorAta",
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": []
    },
    {
      "name": "claimCreatorFees",
      "docs": [
        "pm-AMM pays 50% of swap fees to the market authority's USDC ATA. That",
        "ATA belongs to our PDA, so forward the balance to the thesis creator."
      ],
      "discriminator": [
        0,
        23,
        125,
        234,
        156,
        118,
        134,
        89
      ],
      "accounts": [
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "thesis"
        },
        {
          "name": "mktAuth",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  107,
                  116,
                  95,
                  97,
                  117,
                  116,
                  104
                ]
              },
              {
                "kind": "account",
                "path": "thesis"
              }
            ]
          }
        },
        {
          "name": "feeAta",
          "writable": true
        },
        {
          "name": "creatorAta",
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": []
    },
    {
      "name": "closeCopy",
      "docs": [
        "Close a copy. While the book is live only the copier may close, at fresh",
        "oracle marks (remaining_accounts: a price for every leg) minus the exit",
        "fee. Once the book has settled anyone may close it, at the settled NAV",
        "(which already paid the closing fee), so copier records can be finalized",
        "by a keeper. Between end_ts and settlement it can't close: the result is",
        "the settlement print, not whatever a closer picks."
      ],
      "discriminator": [
        28,
        76,
        198,
        154,
        6,
        250,
        13,
        86
      ],
      "accounts": [
        {
          "name": "signer",
          "signer": true
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "thesis"
        },
        {
          "name": "copybook",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  112,
                  121,
                  98,
                  111,
                  111,
                  107
                ]
              },
              {
                "kind": "account",
                "path": "thesis"
              }
            ]
          }
        },
        {
          "name": "position",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  112,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "thesis"
              },
              {
                "kind": "account",
                "path": "position.index",
                "account": "copyPosition"
              }
            ]
          }
        },
        {
          "name": "copier",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  112,
                  105,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "position.owner",
                "account": "copyPosition"
              }
            ]
          }
        }
      ],
      "args": []
    },
    {
      "name": "commitDecision",
      "docs": [
        "Agent writes the hash of its memo, its probability that the book hits",
        "the target, and its stop, before acting. A newer commit supersedes an",
        "unexecuted older one (both stay on-chain, visible)."
      ],
      "discriminator": [
        21,
        182,
        164,
        56,
        224,
        202,
        107,
        42
      ],
      "accounts": [
        {
          "name": "agent",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "thesis",
          "writable": true,
          "relations": [
            "previousEntry"
          ]
        },
        {
          "name": "desk"
        },
        {
          "name": "entry",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  101,
                  110,
                  116,
                  114,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "thesis"
              },
              {
                "kind": "account",
                "path": "thesis.journalCount",
                "account": "thesis"
              }
            ]
          }
        },
        {
          "name": "previousEntry",
          "writable": true,
          "optional": true
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "kind",
          "type": {
            "defined": {
              "name": "decisionKind"
            }
          }
        },
        {
          "name": "memoHash",
          "type": {
            "array": [
              "u8",
              32
            ]
          }
        },
        {
          "name": "uri",
          "type": "string"
        },
        {
          "name": "confidenceBps",
          "type": "u16"
        },
        {
          "name": "stop",
          "type": {
            "option": {
              "defined": {
                "name": "stopSpec"
              }
            }
          }
        }
      ]
    },
    {
      "name": "copyBook",
      "docs": [
        "Copy a live desk book with `size` paper USD. The copy is marked to the",
        "same fresh oracle prices as the book, pays the same taker fee to open a",
        "slice of every leg, and from then on follows the book exactly: its value",
        "is `net * NAV now / NAV at entry`. remaining_accounts: a fresh price for",
        "every leg of the book."
      ],
      "discriminator": [
        213,
        34,
        176,
        250,
        173,
        153,
        39,
        212
      ],
      "accounts": [
        {
          "name": "owner",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "thesis"
        },
        {
          "name": "copybook",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  112,
                  121,
                  98,
                  111,
                  111,
                  107
                ]
              },
              {
                "kind": "account",
                "path": "thesis"
              }
            ]
          }
        },
        {
          "name": "position",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  112,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "thesis"
              },
              {
                "kind": "account",
                "path": "copybook.count",
                "account": "copyBook"
              }
            ]
          }
        },
        {
          "name": "copier",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  112,
                  105,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "owner"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "size",
          "type": "u64"
        }
      ]
    },
    {
      "name": "createArena",
      "docs": [
        "Model Arena: the same thesis run by 2-4 desks as separate books.",
        "The creator pays the creation fee once per desk."
      ],
      "discriminator": [
        174,
        236,
        45,
        61,
        197,
        215,
        149,
        169
      ],
      "accounts": [
        {
          "name": "creator",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "treasury",
          "writable": true
        },
        {
          "name": "arena",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  97,
                  114,
                  101,
                  110,
                  97
                ]
              },
              {
                "kind": "account",
                "path": "config.arenaCount",
                "account": "config"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "title",
          "type": "string"
        },
        {
          "name": "prompt",
          "type": "string"
        },
        {
          "name": "params",
          "type": {
            "defined": {
              "name": "thesisParams"
            }
          }
        },
        {
          "name": "desks",
          "type": "bytes"
        }
      ]
    },
    {
      "name": "createThesis",
      "discriminator": [
        211,
        194,
        95,
        96,
        95,
        148,
        109,
        108
      ],
      "accounts": [
        {
          "name": "creator",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "treasury",
          "writable": true
        },
        {
          "name": "desk"
        },
        {
          "name": "thesis",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  104,
                  101,
                  115,
                  105,
                  115
                ]
              },
              {
                "kind": "account",
                "path": "config.thesisCount",
                "account": "config"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "title",
          "type": "string"
        },
        {
          "name": "prompt",
          "type": "string"
        },
        {
          "name": "params",
          "type": {
            "defined": {
              "name": "thesisParams"
            }
          }
        },
        {
          "name": "deskIndex",
          "type": "u8"
        }
      ]
    },
    {
      "name": "initConfig",
      "discriminator": [
        23,
        235,
        115,
        232,
        168,
        96,
        1,
        231
      ],
      "accounts": [
        {
          "name": "admin",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "collateralMint"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "treasury",
          "type": "pubkey"
        },
        {
          "name": "creationFeeLamports",
          "type": "u64"
        }
      ]
    },
    {
      "name": "joinArena",
      "docs": [
        "Permissionless: create the book for arena slot `slot` (fee already paid)."
      ],
      "discriminator": [
        135,
        217,
        203,
        200,
        93,
        181,
        131,
        47
      ],
      "accounts": [
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "arena",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  97,
                  114,
                  101,
                  110,
                  97
                ]
              },
              {
                "kind": "account",
                "path": "arena.id",
                "account": "arena"
              }
            ]
          }
        },
        {
          "name": "thesis",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  104,
                  101,
                  115,
                  105,
                  115
                ]
              },
              {
                "kind": "account",
                "path": "config.thesisCount",
                "account": "config"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "slot",
          "type": "u8"
        }
      ]
    },
    {
      "name": "launchArenaGroup",
      "docs": [
        "Create the pm-AMM group market \"which desk wins?\" (authority = arena PDA)."
      ],
      "discriminator": [
        26,
        195,
        27,
        247,
        5,
        19,
        76,
        236
      ],
      "accounts": [
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "arena",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  97,
                  114,
                  101,
                  110,
                  97
                ]
              },
              {
                "kind": "account",
                "path": "arena.id",
                "account": "arena"
              }
            ]
          }
        },
        {
          "name": "arenaAuth",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  97,
                  114,
                  101,
                  110,
                  97,
                  95,
                  97,
                  117,
                  116,
                  104
                ]
              },
              {
                "kind": "account",
                "path": "arena"
              }
            ]
          }
        },
        {
          "name": "groupMarket",
          "writable": true
        },
        {
          "name": "pmAmmProgram",
          "address": "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "groupId",
          "type": "u64"
        }
      ]
    },
    {
      "name": "launchMarket",
      "docs": [
        "Open the pm-AMM binary market for this book. The market authority is a",
        "PDA of this program, so nobody (including the creator) can resolve it",
        "by hand. Liquidity is added separately, directly on pm-AMM, by anyone."
      ],
      "discriminator": [
        155,
        71,
        52,
        221,
        57,
        30,
        255,
        133
      ],
      "accounts": [
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "thesis",
          "writable": true
        },
        {
          "name": "mktAuth",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  107,
                  116,
                  95,
                  97,
                  117,
                  116,
                  104
                ]
              },
              {
                "kind": "account",
                "path": "thesis"
              }
            ]
          }
        },
        {
          "name": "pmMarket",
          "writable": true
        },
        {
          "name": "collateralMint"
        },
        {
          "name": "yesMint",
          "writable": true
        },
        {
          "name": "noMint",
          "writable": true
        },
        {
          "name": "pmVault",
          "writable": true
        },
        {
          "name": "yesMetadata",
          "writable": true
        },
        {
          "name": "noMetadata",
          "writable": true
        },
        {
          "name": "tokenMetadataProgram",
          "address": "metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s"
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "rent",
          "address": "SysvarRent111111111111111111111111111111111"
        },
        {
          "name": "pmAmmProgram",
          "address": "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "marketId",
          "type": "u64"
        }
      ]
    },
    {
      "name": "rebalance",
      "docs": [
        "Replace the book with `targets`, inside the mandate, at oracle marks,",
        "and arm the committed stop. remaining_accounts: Pyth PriceUpdateV2 for",
        "every market in the current book, the targets, the stop and (first",
        "deploy) the benchmark, in any order."
      ],
      "discriminator": [
        108,
        158,
        77,
        9,
        210,
        52,
        88,
        62
      ],
      "accounts": [
        {
          "name": "agent",
          "signer": true
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "thesis",
          "writable": true,
          "relations": [
            "entry"
          ]
        },
        {
          "name": "desk"
        },
        {
          "name": "entry",
          "writable": true
        }
      ],
      "args": [
        {
          "name": "targets",
          "type": {
            "vec": {
              "defined": {
                "name": "legTarget"
              }
            }
          }
        }
      ]
    },
    {
      "name": "recordClose",
      "docs": [
        "Record closing prints for a thesis after its deadline, one or more",
        "markets at a time (oracle accounts in remaining_accounts). For each",
        "market whose feed matches, keep the earliest print with",
        "publish_time >= end_ts. A print with prev_publish_time < end_ts is the",
        "unique first print and is final. Prints later than CLOSE_LATE_WINDOW",
        "need the admin. `settle` uses these when the live accounts have moved on."
      ],
      "discriminator": [
        224,
        89,
        94,
        71,
        158,
        164,
        43,
        199
      ],
      "accounts": [
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "thesis"
        },
        {
          "name": "close",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  108,
                  111,
                  115,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "thesis"
              }
            ]
          }
        },
        {
          "name": "admin",
          "docs": [
            "Required only for prints later than CLOSE_LATE_WINDOW."
          ],
          "signer": true,
          "optional": true
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "setAdmin",
      "discriminator": [
        251,
        163,
        0,
        52,
        91,
        194,
        187,
        92
      ],
      "accounts": [
        {
          "name": "admin",
          "signer": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "admin",
          "type": "pubkey"
        }
      ]
    },
    {
      "name": "setFees",
      "discriminator": [
        137,
        178,
        49,
        58,
        0,
        245,
        242,
        190
      ],
      "accounts": [
        {
          "name": "admin",
          "signer": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "treasury",
          "type": "pubkey"
        },
        {
          "name": "creationFeeLamports",
          "type": "u64"
        }
      ]
    },
    {
      "name": "settle",
      "docs": [
        "Permissionless. After end_ts, mark the book and benchmark at the FIRST",
        "oracle update published at/after end_ts for each feed (enforced with",
        "prev_publish_time < end_ts <= publish_time, so the settler can't pick a",
        "favourable price; Hermes serves it historically), record the result,",
        "update the desk's track record, and resolve the pm-AMM market via the",
        "authority PDA."
      ],
      "discriminator": [
        175,
        42,
        185,
        87,
        144,
        131,
        102,
        212
      ],
      "accounts": [
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "thesis",
          "writable": true
        },
        {
          "name": "desk",
          "writable": true
        },
        {
          "name": "mktAuth",
          "optional": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  107,
                  116,
                  95,
                  97,
                  117,
                  116,
                  104
                ]
              },
              {
                "kind": "account",
                "path": "thesis"
              }
            ]
          }
        },
        {
          "name": "pmMarket",
          "writable": true,
          "optional": true
        },
        {
          "name": "pmAmmProgram",
          "optional": true,
          "address": "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y"
        },
        {
          "name": "admin",
          "docs": [
            "Only for fallback settlement after SETTLE_GRACE."
          ],
          "signer": true,
          "optional": true
        },
        {
          "name": "close",
          "docs": [
            "Closing prints recorded with `record_close`."
          ],
          "optional": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  108,
                  111,
                  115,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "thesis"
              }
            ]
          }
        }
      ],
      "args": []
    },
    {
      "name": "settleArena",
      "docs": [
        "Permissionless. Once every arena book is settled, the desk with the",
        "highest excess return wins (ties: lowest slot) and the group market is",
        "resolved. If not every leg was attached, the group is cancelled",
        "(all legs NO) so no funds are stuck. remaining_accounts: the arena's",
        "thesis accounts in slot order."
      ],
      "discriminator": [
        222,
        130,
        112,
        108,
        20,
        135,
        200,
        13
      ],
      "accounts": [
        {
          "name": "arena",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  97,
                  114,
                  101,
                  110,
                  97
                ]
              },
              {
                "kind": "account",
                "path": "arena.id",
                "account": "arena"
              }
            ]
          }
        },
        {
          "name": "arenaAuth",
          "optional": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  97,
                  114,
                  101,
                  110,
                  97,
                  95,
                  97,
                  117,
                  116,
                  104
                ]
              },
              {
                "kind": "account",
                "path": "arena"
              }
            ]
          }
        },
        {
          "name": "groupMarket",
          "writable": true,
          "optional": true
        },
        {
          "name": "pmAmmProgram",
          "optional": true,
          "address": "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y"
        }
      ],
      "args": []
    },
    {
      "name": "triggerStop",
      "docs": [
        "Permissionless. When a fresh oracle price crosses the book's committed",
        "stop, flatten the whole book at oracle marks. The agent can't ignore",
        "its own invalidation condition. remaining_accounts: prices for every",
        "leg and the stop market."
      ],
      "discriminator": [
        248,
        232,
        192,
        71,
        8,
        21,
        146,
        174
      ],
      "accounts": [
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "thesis",
          "writable": true
        }
      ],
      "args": []
    },
    {
      "name": "updateDesk",
      "docs": [
        "Rotate a desk's key (takes effect for every book it runs; the track",
        "record stays with the desk) or pause it."
      ],
      "discriminator": [
        180,
        242,
        175,
        189,
        47,
        125,
        121,
        90
      ],
      "accounts": [
        {
          "name": "admin",
          "signer": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "desk",
          "writable": true
        }
      ],
      "args": [
        {
          "name": "key",
          "type": "pubkey"
        },
        {
          "name": "active",
          "type": "bool"
        }
      ]
    },
    {
      "name": "upsertMarket",
      "docs": [
        "Add (index == market_count) or edit a perp market."
      ],
      "discriminator": [
        73,
        122,
        217,
        17,
        70,
        77,
        57,
        39
      ],
      "accounts": [
        {
          "name": "admin",
          "signer": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "index",
          "type": "u8"
        },
        {
          "name": "symbol",
          "type": "string"
        },
        {
          "name": "feedId",
          "type": {
            "array": [
              "u8",
              32
            ]
          }
        },
        {
          "name": "maxLeverageBps",
          "type": "u16"
        },
        {
          "name": "active",
          "type": "bool"
        }
      ]
    }
  ],
  "accounts": [
    {
      "name": "arena",
      "discriminator": [
        243,
        215,
        44,
        44,
        231,
        211,
        232,
        168
      ]
    },
    {
      "name": "closePrices",
      "discriminator": [
        61,
        164,
        39,
        26,
        212,
        223,
        183,
        24
      ]
    },
    {
      "name": "config",
      "discriminator": [
        155,
        12,
        170,
        224,
        30,
        250,
        204,
        130
      ]
    },
    {
      "name": "copier",
      "discriminator": [
        191,
        101,
        65,
        98,
        153,
        22,
        173,
        6
      ]
    },
    {
      "name": "copyBook",
      "discriminator": [
        168,
        4,
        99,
        153,
        34,
        164,
        144,
        118
      ]
    },
    {
      "name": "copyPosition",
      "discriminator": [
        251,
        49,
        172,
        183,
        224,
        211,
        207,
        224
      ]
    },
    {
      "name": "desk",
      "discriminator": [
        33,
        28,
        147,
        6,
        226,
        158,
        166,
        73
      ]
    },
    {
      "name": "journalEntry",
      "discriminator": [
        255,
        74,
        177,
        178,
        227,
        112,
        46,
        152
      ]
    },
    {
      "name": "thesis",
      "discriminator": [
        234,
        135,
        245,
        206,
        132,
        164,
        99,
        8
      ]
    }
  ],
  "events": [
    {
      "name": "arenaCreated",
      "discriminator": [
        93,
        57,
        84,
        96,
        112,
        3,
        148,
        17
      ]
    },
    {
      "name": "arenaSettled",
      "discriminator": [
        54,
        201,
        162,
        154,
        85,
        183,
        209,
        60
      ]
    },
    {
      "name": "copied",
      "discriminator": [
        211,
        179,
        76,
        103,
        210,
        175,
        157,
        116
      ]
    },
    {
      "name": "copyClosed",
      "discriminator": [
        117,
        129,
        33,
        212,
        46,
        101,
        195,
        43
      ]
    },
    {
      "name": "decisionCommitted",
      "discriminator": [
        156,
        253,
        162,
        164,
        81,
        212,
        161,
        221
      ]
    },
    {
      "name": "marketLaunched",
      "discriminator": [
        3,
        131,
        135,
        22,
        34,
        200,
        136,
        254
      ]
    },
    {
      "name": "rebalanced",
      "discriminator": [
        74,
        101,
        57,
        244,
        181,
        179,
        52,
        182
      ]
    },
    {
      "name": "settled",
      "discriminator": [
        232,
        210,
        40,
        17,
        142,
        124,
        145,
        238
      ]
    },
    {
      "name": "stopTriggered",
      "discriminator": [
        60,
        210,
        41,
        185,
        225,
        181,
        204,
        130
      ]
    },
    {
      "name": "thesisCreated",
      "discriminator": [
        119,
        155,
        105,
        249,
        93,
        181,
        160,
        70
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "notAdmin",
      "msg": "Only the admin can do this"
    },
    {
      "code": 6001,
      "name": "notAgent",
      "msg": "Only the thesis agent can do this"
    },
    {
      "code": 6002,
      "name": "badMarketIndex",
      "msg": "Market index out of range"
    },
    {
      "code": 6003,
      "name": "marketInactive",
      "msg": "Market is not active"
    },
    {
      "code": 6004,
      "name": "invalidParams",
      "msg": "Invalid thesis parameters"
    },
    {
      "code": 6005,
      "name": "stringTooLong",
      "msg": "String too long"
    },
    {
      "code": 6006,
      "name": "wrongStatus",
      "msg": "Thesis is not in the right status for this action"
    },
    {
      "code": 6007,
      "name": "thesisEnded",
      "msg": "Thesis has ended"
    },
    {
      "code": 6008,
      "name": "thesisNotEnded",
      "msg": "Thesis has not ended yet"
    },
    {
      "code": 6009,
      "name": "noPendingDecision",
      "msg": "No pending decision: commit a memo before trading"
    },
    {
      "code": 6010,
      "name": "commitTooRecent",
      "msg": "Memo must be committed at least one slot before execution"
    },
    {
      "code": 6011,
      "name": "wrongJournalEntry",
      "msg": "Journal entry does not match the pending decision"
    },
    {
      "code": 6012,
      "name": "rebalanceTooSoon",
      "msg": "Rebalance too soon after the last one"
    },
    {
      "code": 6013,
      "name": "tooManyLegs",
      "msg": "Too many legs for this mandate"
    },
    {
      "code": 6014,
      "name": "duplicateLeg",
      "msg": "Duplicate market in target book"
    },
    {
      "code": 6015,
      "name": "zeroLeg",
      "msg": "Zero-size leg"
    },
    {
      "code": 6016,
      "name": "leverageExceeded",
      "msg": "Gross leverage exceeds mandate"
    },
    {
      "code": 6017,
      "name": "legLeverageExceeded",
      "msg": "Single-leg leverage exceeds market cap"
    },
    {
      "code": 6018,
      "name": "turnoverExceeded",
      "msg": "Turnover exceeds mandate"
    },
    {
      "code": 6019,
      "name": "missingPrice",
      "msg": "Missing oracle price for a required market"
    },
    {
      "code": 6020,
      "name": "badOracleAccount",
      "msg": "Oracle account is not a valid fully-verified Pyth price update"
    },
    {
      "code": 6021,
      "name": "stalePrice",
      "msg": "Oracle price is stale"
    },
    {
      "code": 6022,
      "name": "priceOutsideWindow",
      "msg": "Settlement needs the first oracle update at or after end_ts"
    },
    {
      "code": 6023,
      "name": "badPrice",
      "msg": "Oracle price confidence too wide or price non-positive"
    },
    {
      "code": 6024,
      "name": "bookLiquidated",
      "msg": "Book is liquidated: only an empty target book is allowed"
    },
    {
      "code": 6025,
      "name": "marketAlreadyLaunched",
      "msg": "Prediction market already launched"
    },
    {
      "code": 6026,
      "name": "wrongPmAccount",
      "msg": "Prediction market account mismatch"
    },
    {
      "code": 6027,
      "name": "mathOverflow",
      "msg": "Math overflow"
    },
    {
      "code": 6028,
      "name": "feedImmutable",
      "msg": "Feed id of a listed market is immutable"
    },
    {
      "code": 6029,
      "name": "freezeWindow",
      "msg": "Final window: the book may only be reduced"
    },
    {
      "code": 6030,
      "name": "fallbackNotAllowed",
      "msg": "Fallback settlement is admin-only and only after the grace period"
    },
    {
      "code": 6031,
      "name": "badDesk",
      "msg": "Desk index out of range or inactive"
    },
    {
      "code": 6032,
      "name": "stopAlreadyHit",
      "msg": "Stop would trigger immediately at the current price"
    },
    {
      "code": 6033,
      "name": "stopNotHit",
      "msg": "Stop price has not been crossed"
    },
    {
      "code": 6034,
      "name": "noStop",
      "msg": "Book has no committed stop"
    },
    {
      "code": 6035,
      "name": "badArena",
      "msg": "Arena needs 2-4 distinct active desks"
    },
    {
      "code": 6036,
      "name": "slotTaken",
      "msg": "Arena slot already filled"
    },
    {
      "code": 6037,
      "name": "arenaIncomplete",
      "msg": "Every desk must join the arena first"
    },
    {
      "code": 6038,
      "name": "arenaNotSettled",
      "msg": "Every arena book must be settled first"
    },
    {
      "code": 6039,
      "name": "arenaSettled",
      "msg": "Arena already settled"
    },
    {
      "code": 6040,
      "name": "groupAlreadyLaunched",
      "msg": "Group market already launched"
    },
    {
      "code": 6041,
      "name": "groupNotLaunched",
      "msg": "Group market not launched"
    },
    {
      "code": 6042,
      "name": "closeTooLate",
      "msg": "Closing print is too late for permissionless recording; admin only"
    },
    {
      "code": 6043,
      "name": "noClosePrint",
      "msg": "No usable closing print recorded for a required market"
    },
    {
      "code": 6044,
      "name": "badCopySize",
      "msg": "Copy size must be between $10 and $1,000,000 (paper)"
    },
    {
      "code": 6045,
      "name": "notCopyOwner",
      "msg": "Only the copier can close a copy before the book settles"
    },
    {
      "code": 6046,
      "name": "copyClosed",
      "msg": "Copy already closed"
    },
    {
      "code": 6047,
      "name": "awaitingSettlement",
      "msg": "Book has ended; the copy closes at the settlement price once it settles"
    }
  ],
  "types": [
    {
      "name": "arena",
      "docs": [
        "Model Arena: the same thesis, run by 2-4 AI desks as separate on-chain",
        "books, with a pm-AMM multi-outcome market on which desk wins."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "id",
            "type": "u64"
          },
          {
            "name": "creator",
            "type": "pubkey"
          },
          {
            "name": "title",
            "type": {
              "array": [
                "u8",
                64
              ]
            }
          },
          {
            "name": "prompt",
            "type": {
              "array": [
                "u8",
                280
              ]
            }
          },
          {
            "name": "createdTs",
            "type": "i64"
          },
          {
            "name": "params",
            "type": {
              "defined": {
                "name": "thesisParams"
              }
            }
          },
          {
            "name": "deskCount",
            "type": "u8"
          },
          {
            "name": "desks",
            "type": {
              "array": [
                "u8",
                4
              ]
            }
          },
          {
            "name": "theses",
            "type": {
              "array": [
                "pubkey",
                4
              ]
            }
          },
          {
            "name": "joined",
            "type": "u8"
          },
          {
            "name": "groupMarket",
            "type": "pubkey"
          },
          {
            "name": "groupId",
            "type": "u64"
          },
          {
            "name": "legMarkets",
            "type": {
              "array": [
                "pubkey",
                4
              ]
            }
          },
          {
            "name": "legsAttached",
            "type": "u8"
          },
          {
            "name": "settled",
            "type": "bool"
          },
          {
            "name": "winner",
            "docs": [
              "Winning slot (0..desk_count), u8::MAX if unresolved."
            ],
            "type": "u8"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "authBump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "arenaCreated",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "arena",
            "type": "pubkey"
          },
          {
            "name": "id",
            "type": "u64"
          },
          {
            "name": "desks",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "arenaSettled",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "arena",
            "type": "pubkey"
          },
          {
            "name": "winner",
            "type": "u8"
          },
          {
            "name": "excessBps",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "closePrices",
      "docs": [
        "Closing prints for one thesis, recorded per market after its deadline by",
        "`record_close`. Each slot keeps the earliest print at or after `end_ts`, so",
        "settlement no longer depends on catching an oracle account in one window.",
        "PDA: [\"close\", thesis]."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "thesis",
            "type": "pubkey"
          },
          {
            "name": "price",
            "docs": [
              "Price per market index, micro-USD (0 = not recorded)."
            ],
            "type": {
              "array": [
                "i64",
                24
              ]
            }
          },
          {
            "name": "publishTime",
            "docs": [
              "publish_time of the recorded print (0 = not recorded)."
            ],
            "type": {
              "array": [
                "i64",
                24
              ]
            }
          },
          {
            "name": "exact",
            "docs": [
              "true when the print is provably the first one at/after end_ts",
              "(prev_publish_time < end_ts); exact prints are final."
            ],
            "type": {
              "array": [
                "bool",
                24
              ]
            }
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "config",
      "docs": [
        "Global configuration: the AI desks, the perp market universe, and the",
        "prediction-market collateral."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "admin",
            "type": "pubkey"
          },
          {
            "name": "collateralMint",
            "docs": [
              "Collateral for pm-AMM markets (devnet mUSDC / mainnet USDC)."
            ],
            "type": "pubkey"
          },
          {
            "name": "deskCount",
            "docs": [
              "Number of registered AI desks (Desk PDAs [\"desk\", index])."
            ],
            "type": "u8"
          },
          {
            "name": "marketCount",
            "type": "u8"
          },
          {
            "name": "markets",
            "type": {
              "array": [
                {
                  "defined": {
                    "name": "perpMarket"
                  }
                },
                24
              ]
            }
          },
          {
            "name": "thesisCount",
            "type": "u64"
          },
          {
            "name": "arenaCount",
            "type": "u64"
          },
          {
            "name": "treasury",
            "docs": [
              "Receives the creation fee (pays for agent research + journal rent)."
            ],
            "type": "pubkey"
          },
          {
            "name": "creationFeeLamports",
            "type": "u64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "copied",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "thesis",
            "type": "pubkey"
          },
          {
            "name": "position",
            "type": "pubkey"
          },
          {
            "name": "owner",
            "type": "pubkey"
          },
          {
            "name": "size",
            "type": "u64"
          },
          {
            "name": "net",
            "type": "i64"
          },
          {
            "name": "entryNav",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "copier",
      "docs": [
        "A copier's public track record. PDA: [\"copier\", owner]."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "owner",
            "type": "pubkey"
          },
          {
            "name": "copies",
            "type": "u32"
          },
          {
            "name": "closed",
            "type": "u32"
          },
          {
            "name": "wins",
            "docs": [
              "Closed copies that made money."
            ],
            "type": "u32"
          },
          {
            "name": "pnlSum",
            "docs": [
              "Sum of realized PnL over closed copies, micro-USD."
            ],
            "type": "i64"
          },
          {
            "name": "recent",
            "docs": [
              "The latest copies (ring buffer, newest at (copies - 1) % COPIER_RECENT)."
            ],
            "type": {
              "array": [
                "pubkey",
                8
              ]
            }
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "copyBook",
      "docs": [
        "Copy trading: per-book index of everyone copying it. PDA: [\"copybook\", thesis]."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "thesis",
            "type": "pubkey"
          },
          {
            "name": "count",
            "docs": [
              "Copies ever opened; the next copy is [\"copy\", thesis, count as u32 LE]."
            ],
            "type": "u32"
          },
          {
            "name": "open",
            "docs": [
              "Copies still open."
            ],
            "type": "u32"
          },
          {
            "name": "openSize",
            "docs": [
              "Paper USD (micro) currently following this book, at entry size."
            ],
            "type": "u64"
          },
          {
            "name": "closedPnl",
            "docs": [
              "Sum of realized copier PnL, micro-USD."
            ],
            "type": "i64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "copyClosed",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "thesis",
            "type": "pubkey"
          },
          {
            "name": "position",
            "type": "pubkey"
          },
          {
            "name": "owner",
            "type": "pubkey"
          },
          {
            "name": "exitValue",
            "type": "i64"
          },
          {
            "name": "pnl",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "copyPosition",
      "docs": [
        "One copy of a desk's book. It holds no trades of its own: its value is",
        "`net * book NAV now / book NAV at entry`, so every later desk rebalance,",
        "fee, stop and settlement flows through exactly. Paper USD, like the book.",
        "PDA: [\"copy\", thesis, index u32 LE]."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "owner",
            "type": "pubkey"
          },
          {
            "name": "thesis",
            "type": "pubkey"
          },
          {
            "name": "index",
            "type": "u32"
          },
          {
            "name": "size",
            "docs": [
              "Paper USD the copier put in, micro-USD."
            ],
            "type": "u64"
          },
          {
            "name": "net",
            "docs": [
              "`size` after the taker fee to open a slice of every leg."
            ],
            "type": "i64"
          },
          {
            "name": "entryNav",
            "docs": [
              "Book NAV marked to fresh oracle prices when the copy opened."
            ],
            "type": "i64"
          },
          {
            "name": "entryTs",
            "type": "i64"
          },
          {
            "name": "entryRebalance",
            "docs": [
              "Book's rebalance_count at entry (desk trades the copy has followed = now - this)."
            ],
            "type": "u32"
          },
          {
            "name": "closed",
            "type": "bool"
          },
          {
            "name": "exitValue",
            "docs": [
              "Paper USD paid out when closed (after the exit fee; 0 while open)."
            ],
            "type": "i64"
          },
          {
            "name": "exitTs",
            "type": "i64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "decisionCommitted",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "thesis",
            "type": "pubkey"
          },
          {
            "name": "index",
            "type": "u32"
          },
          {
            "name": "memoHash",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "confidenceBps",
            "type": "u16"
          }
        ]
      }
    },
    {
      "name": "decisionKind",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "deploy"
          },
          {
            "name": "rebalance"
          },
          {
            "name": "hold"
          },
          {
            "name": "close"
          }
        ]
      }
    },
    {
      "name": "desk",
      "docs": [
        "One AI desk (one model). It signs with its own key, can only commit memos",
        "and trade paper books inside each mandate, and never holds funds. The",
        "program keeps its public track record here. PDA: [\"desk\", index]."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "index",
            "type": "u8"
          },
          {
            "name": "key",
            "type": "pubkey"
          },
          {
            "name": "name",
            "type": {
              "array": [
                "u8",
                16
              ]
            }
          },
          {
            "name": "model",
            "docs": [
              "Model identifier, e.g. \"claude-opus-5-5\" or \"nosana/qwen3.5\"."
            ],
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "active",
            "type": "bool"
          },
          {
            "name": "settled",
            "type": "u32"
          },
          {
            "name": "hits",
            "docs": [
              "Theses whose book hit its target (market resolved YES)."
            ],
            "type": "u32"
          },
          {
            "name": "brierSum",
            "docs": [
              "Sum of squared forecast errors in bps (each term in 0..=10_000).",
              "Brier score = brier_sum / settled / 10_000. Lower is better."
            ],
            "type": "u64"
          },
          {
            "name": "excessSumBps",
            "docs": [
              "Sum of excess returns vs benchmark, bps."
            ],
            "type": "i64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "journalEntry",
      "docs": [
        "One agent decision. The memo hash, stated confidence and stop are written",
        "on-chain at least one slot before the trade they justify can execute."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "thesis",
            "type": "pubkey"
          },
          {
            "name": "index",
            "type": "u32"
          },
          {
            "name": "kind",
            "type": {
              "defined": {
                "name": "decisionKind"
              }
            }
          },
          {
            "name": "memoHash",
            "docs": [
              "sha256 of the full memo JSON served at `uri`."
            ],
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "uri",
            "type": {
              "array": [
                "u8",
                128
              ]
            }
          },
          {
            "name": "confidenceBps",
            "type": "u16"
          },
          {
            "name": "stop",
            "type": {
              "option": {
                "defined": {
                  "name": "stopSpec"
                }
              }
            }
          },
          {
            "name": "committedTs",
            "type": "i64"
          },
          {
            "name": "committedSlot",
            "type": "u64"
          },
          {
            "name": "executed",
            "type": "bool"
          },
          {
            "name": "superseded",
            "type": "bool"
          },
          {
            "name": "executedTs",
            "type": "i64"
          },
          {
            "name": "navAfter",
            "type": "i64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "leg",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "market",
            "type": "u8"
          },
          {
            "name": "qty",
            "docs": [
              "Signed position size in micro base units (1e-6). Negative = short."
            ],
            "type": "i64"
          },
          {
            "name": "entryPrice",
            "docs": [
              "Entry (mark) price in micro-USD (1e-6)."
            ],
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "legTarget",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "market",
            "type": "u8"
          },
          {
            "name": "qty",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "marketLaunched",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "thesis",
            "type": "pubkey"
          },
          {
            "name": "pmMarket",
            "type": "pubkey"
          },
          {
            "name": "marketId",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "perpMarket",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "symbol",
            "type": {
              "array": [
                "u8",
                16
              ]
            }
          },
          {
            "name": "feedId",
            "docs": [
              "Pyth price feed id (32 bytes)."
            ],
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "maxLeverageBps",
            "docs": [
              "Max notional / NAV for a single leg on this market, in bps (10_000 = 1x)."
            ],
            "type": "u16"
          },
          {
            "name": "active",
            "type": "bool"
          }
        ]
      }
    },
    {
      "name": "rebalanced",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "thesis",
            "type": "pubkey"
          },
          {
            "name": "entry",
            "type": "u32"
          },
          {
            "name": "nav",
            "type": "i64"
          },
          {
            "name": "gross",
            "type": "i64"
          },
          {
            "name": "fee",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "settled",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "thesis",
            "type": "pubkey"
          },
          {
            "name": "finalNav",
            "type": "i64"
          },
          {
            "name": "excessBps",
            "type": "i64"
          },
          {
            "name": "yes",
            "type": "bool"
          }
        ]
      }
    },
    {
      "name": "stopSpec",
      "docs": [
        "The agent's committed \"I'm wrong if…\" condition. Once live, anyone can",
        "flatten the book the moment a fresh oracle price crosses it."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "market",
            "type": "u8"
          },
          {
            "name": "price",
            "docs": [
              "Trigger price, micro-USD."
            ],
            "type": "i64"
          },
          {
            "name": "above",
            "docs": [
              "true: trigger when price >= `price`; false: when price <= `price`."
            ],
            "type": "bool"
          }
        ]
      }
    },
    {
      "name": "stopTriggered",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "thesis",
            "type": "pubkey"
          },
          {
            "name": "market",
            "type": "u8"
          },
          {
            "name": "price",
            "type": "i64"
          },
          {
            "name": "nav",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "thesis",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "creator",
            "type": "pubkey"
          },
          {
            "name": "desk",
            "docs": [
              "Index of the desk (AI model) running this book."
            ],
            "type": "u8"
          },
          {
            "name": "arena",
            "docs": [
              "Arena this book competes in (default = solo thesis)."
            ],
            "type": "pubkey"
          },
          {
            "name": "id",
            "type": "u64"
          },
          {
            "name": "title",
            "type": {
              "array": [
                "u8",
                64
              ]
            }
          },
          {
            "name": "prompt",
            "type": {
              "array": [
                "u8",
                280
              ]
            }
          },
          {
            "name": "createdTs",
            "type": "i64"
          },
          {
            "name": "startTs",
            "type": "i64"
          },
          {
            "name": "freezeTs",
            "docs": [
              "From here to end_ts the book may only shrink (no new risk near the deadline)."
            ],
            "type": "i64"
          },
          {
            "name": "params",
            "type": {
              "defined": {
                "name": "thesisParams"
              }
            }
          },
          {
            "name": "benchmarkStartPrice",
            "type": "i64"
          },
          {
            "name": "initialNav",
            "type": "i64"
          },
          {
            "name": "cash",
            "type": "i64"
          },
          {
            "name": "feesPaid",
            "type": "i64"
          },
          {
            "name": "legCount",
            "type": "u8"
          },
          {
            "name": "legs",
            "type": {
              "array": [
                {
                  "defined": {
                    "name": "leg"
                  }
                },
                8
              ]
            }
          },
          {
            "name": "lastRebalanceTs",
            "type": "i64"
          },
          {
            "name": "rebalanceCount",
            "type": "u32"
          },
          {
            "name": "stop",
            "type": {
              "option": {
                "defined": {
                  "name": "stopSpec"
                }
              }
            }
          },
          {
            "name": "stopsTriggered",
            "type": "u16"
          },
          {
            "name": "journalCount",
            "type": "u32"
          },
          {
            "name": "pendingEntry",
            "type": {
              "option": "u32"
            }
          },
          {
            "name": "confidenceBps",
            "docs": [
              "Desk's stated probability (bps) at deploy that the book hits its target."
            ],
            "type": "u16"
          },
          {
            "name": "pmMarket",
            "type": "pubkey"
          },
          {
            "name": "pmMarketId",
            "type": "u64"
          },
          {
            "name": "status",
            "type": {
              "defined": {
                "name": "thesisStatus"
              }
            }
          },
          {
            "name": "finalNav",
            "type": "i64"
          },
          {
            "name": "finalBenchmarkPrice",
            "type": "i64"
          },
          {
            "name": "excessBps",
            "type": "i64"
          },
          {
            "name": "outcome",
            "docs": [
              "0 = unresolved, 1 = YES (beat benchmark by target), 2 = NO."
            ],
            "type": "u8"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "mktAuthBump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "thesisCreated",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "thesis",
            "type": "pubkey"
          },
          {
            "name": "creator",
            "type": "pubkey"
          },
          {
            "name": "id",
            "type": "u64"
          },
          {
            "name": "desk",
            "type": "u8"
          },
          {
            "name": "arena",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "thesisParams",
      "docs": [
        "Mandate + question parameters shared by solo theses and arenas."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "endTs",
            "type": "i64"
          },
          {
            "name": "benchmarkMarket",
            "docs": [
              "Market index, or BENCH_CASH for absolute return."
            ],
            "type": "u8"
          },
          {
            "name": "targetExcessBps",
            "docs": [
              "Book must beat the benchmark by at least this many bps for YES."
            ],
            "type": "i32"
          },
          {
            "name": "maxLeverageBps",
            "docs": [
              "Max gross notional / NAV, bps."
            ],
            "type": "u16"
          },
          {
            "name": "maxLegs",
            "type": "u8"
          },
          {
            "name": "maxTurnoverBps",
            "docs": [
              "Max traded notional / NAV per rebalance after the first deploy, bps."
            ],
            "type": "u16"
          },
          {
            "name": "minRebalanceInterval",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "thesisStatus",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "drafting"
          },
          {
            "name": "live"
          },
          {
            "name": "settled"
          }
        ]
      }
    }
  ]
};
