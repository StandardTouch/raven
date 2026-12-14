import { describe, expect, it } from "vitest"
import { nativeMicError } from "./voice"

describe("nativeMicError", () => {
    const error = (message: string) => Object.assign(new Error(message), { message })

    it("maps the plugin's rejection words", () => {
        expect(nativeMicError(error("blocked"))).toBe("blocked")
        expect(nativeMicError(error("missing"))).toBe("missing")
        expect(nativeMicError(error("busy"))).toBe("busy")
        expect(nativeMicError(error("unknown"))).toBe("unknown")
        expect(nativeMicError("nope")).toBe("unknown")
    })
})
