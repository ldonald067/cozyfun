import re,subprocess,os
R="<repo>"; O=R+"/.tmp/light/review"; os.makedirs(O,exist_ok=True); rd=lambda p:open(f"{R}/{p}").read()
L=rd(".claude/skills/adversarial-review/references/reviewer-lenses.md"); B=".claude/skills/adversarial-review/brain/"
secs={m.group(1).strip().lower():m.group(0) for m in re.finditer(r"^#{2,3} (.+?)\n.*?(?=^#{2,3} |\Z)",L,re.S|re.M)}
def lens(n): return next(v for k,v in secs.items() if n in k)
diff=subprocess.run(["git","diff","--cached"],cwd=R,capture_output=True,text=True).stdout
intent="""INTENT: what burns (fire, lava, meteors, sparks, lit rockets, embers, fresh glass; stardust, wellspring and moonwater faintly) should light nearby surfaces, fading with distance and stopping at walls so they cast shadows. The owner picked this look from moving mocks. It must be renderer only, steady, cheap, and leave every material recognisable. Whether to have the light at all is settled: judge whether this does it well.
CLAIMS to attack: (1) a frame is right even when the board is painted while paused, resized, or unchanged since the last frame; (2) a board with nothing burning is drawn exactly as before; (3) the new check in scripts/renderer-probe.mjs fails when any part of the light breaks; (4) no material or readable state (wet/dry, hot/cold, wellspring states, scorched, bud/seed head, cosmic) becomes confusable under the light; (5) it costs under 1 ms on an average frame; (6) docs and comments are true."""
P={"skeptic":["prove-it-works","fix-root-causes"],"architect":["boundary-discipline","serialize-shared-state-mutations","foundational-thinking"],"minimalist":["subtract-before-you-add","outcome-oriented-execution"],"perceptual":["prove-it-works","outcome-oriented-execution"]}
for n,ps in P.items():
    t=f"You are an adversarial reviewer. Find real problems, do not validate the work. Cite files, lines and concrete failure scenarios. Rate each finding high (blocks ship), medium (should fix) or low. Write a numbered markdown list, at most 8 findings, no preamble. You are in the repository, read only: open any file you need. Do not run npm scripts.\n\n{intent}\n\n# YOUR LENS\n{lens(n)}\n\n# PRINCIPLES\n"+"\n\n".join(rd(B+p+".md") for p in ps)+"\n\n# THE REPOSITORY'S REVIEW BAR\n"+rd("docs/CODE_REVIEW.md")+"\n\n# DIFF\n"+diff
    open(f"{O}/{n}.prompt","w").write(t); print(n,len(t)>>10,"KB")
