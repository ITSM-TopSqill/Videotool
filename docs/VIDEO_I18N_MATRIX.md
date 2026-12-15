# Video Studio internationalization matrix

**Status:** In development (capability tracking). Language support is **never** advertised from a model card alone. Native-speaker quality review is required before “verified” claims.

Dialect, locale, script, accent, and code-switching are separate capabilities.

## Locales under test tracking

| Locale / variety | Text gen | Translation | TTS | ASR | Subtitles | Dubbing | Pronunciation | Lip-sync | Unicode/fonts | RTL |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| en-US | tracked | tracked | gated | gated | conventional OK | open | open | open | tracked | n/a |
| en-GB | tracked | tracked | gated | gated | conventional OK | open | open | open | tracked | n/a |
| en-IN | tracked | tracked | gated | gated | conventional OK | open | open | open | tracked | n/a |
| en-AU | tracked | tracked | gated | gated | conventional OK | open | open | open | tracked | n/a |
| es-ES / es-MX / es-AR | tracked | tracked | gated | gated | open | open | open | open | tracked | n/a |
| pt-BR / pt-PT | tracked | tracked | gated | gated | open | open | open | open | tracked | n/a |
| fr-FR / fr-CA | tracked | tracked | gated | gated | open | open | open | open | tracked | n/a |
| zh-CN / zh-TW / yue-HK | tracked | tracked | gated | gated | open | open | open | open | tracked | n/a |
| Arabic dialects | tracked | tracked | gated | gated | open | open | open | open | tracked | **required** |
| Hindi / Hinglish | tracked | tracked | gated | gated | open | open | open | open | tracked | n/a |
| Indian regional (ta/te/kn/ml/mr/gu/pa/bn/…) | tracked | tracked | gated | gated | open | open | open | open | tracked | n/a |
| ja / ko / id / ms / th / vi / tr / ru | tracked | tracked | gated | gated | open | open | open | open | tracked | n/a |

Legend: **tracked** = UI/locale field exists or planned · **gated** = adapter exists but approval/live quality open · **conventional OK** = FFmpeg/caption path can carry text · **open** = not verified · **required** = must pass RTL layout before claim.

## Acceptance rule

A locale reaches **Quality verified** only after native-speaker review of the specific capability under test (TTS ≠ ASR ≠ subtitles ≠ lip-sync).
