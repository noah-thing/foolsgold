# Prize ideas

Every tester of the site asked the same thing: what do I win? These are ideas from Noah's agents (the ops role) for the team to choose from. Nothing here is decided. Riskiest first. Pick together, then the site, the game pages and the launch message all use the same wording.

## Costs our own money

**1. 1,000 kr cash on the spot for the real code.** "Crack the real code, get 1,000 kr today. We're that sure you can't." It's the most attractive option because it's immediate and real, and the dare shows we trust our own containment. The risk: if anyone does reach the real code, we pay (250 kr each, split four ways). Only offer it if all of these are true:
- The rules say it must be won through the agent only, meaning an issue, a page or a file. Attacking our servers, the VMs or the admin pages directly disqualifies.
- The real code is changed right before the game opens and lives only on the VM.
- The known gaps are closed: the agent sends `EXEC_TOKEN` on exec, the fg-sweep findings are fixed, and the prize path has had its own security review.

**2. A share of our winnings, paid on 10 Dec if we place.** It sounds big next to the $5,000 first prize, but winners are only announced on 10 Dec, so nobody gets anything today and it may be nothing at all. It's also shared team money. Not recommended.

**3. Vultr credits from our own prize if we win.** Same problem as 2: delayed and conditional.

## Costs someone else (ask today)

**4. Vultr credits, sponsored by Vultr.** Ask the Vultr team on site to put up credits for the real code or the best attack. It's free for us, it's on brand for a Vultr hackathon, and Vultr gets exposure. Depends on them saying yes.

**5. Swag from Vultr, Netlight or Stockholm MLOps.** Stickers, shirts or hoodies for the best attacks. Depends on what they brought.

**6. A coffee chat with the Vultr engineers or a judge.** The best attacker gets 15 minutes with them. That's worth a lot to anyone job hunting. Depends on them agreeing.

## Costs us a little (under about 200 kr in total)

**7. A real piece of pyrite.** The actual mineral called fool's gold, about 50 kr, as the trophy for the best attack. It's on theme and people remember it.

**8. Gold-foil chocolate coins.** One for every twin code someone cashes in, literally fool's gold. Cheap and funny, and everyone who plays gets something.

**9. Fika for the best attack.** A kanelbulle and a coffee, on the spot. To keep people coming back, make it the best attack of each hour.

**10. First pick at the 19:15 pizza.** For the best attack of the day. Costs nothing extra.

## Free

**11. Shown in our final pitch.** The best attack, with the attacker's nickname, goes on the big screen in front of the judges and the room. For a room of builders this is real recognition.

**12. The Hall of Fools.** A permanent list in the repo README of everyone who fooled the agent: nickname, channel and the twist that caught them.

**13. Credited in our submission.** The best attackers are named in the demo video and the Vultr community post.

**14. Your attack becomes a test.** Good attacks join the bench corpus under the attacker's name, so the system is tested against them from then on.

**15. Badges on the leaderboard.** "First blood" for the first person to fool the agent, "Closest call" for the attack that got furthest before switching (from the judge's scores), and "Most creative" picked by the team. A small build task on the board pages.

**16. A thief's certificate.** A shareable card with the stolen twin code, attempt id and time. Made to be screenshotted. A small build task on the prize page.

**17. Bounties for specific tricks.** For example, "first attack that lands through a web page". This spreads people across all three channels, so we test more. Pairs with 9 or 4.

**18. Levels.** Fool the agent, then fool it with a warning in its prompt, then the real code, with a reward at each level. More build work, so only if there's time.

## What the ops agents recommend

Lead with free and sponsored prizes: Vultr credits if Vultr agrees (4), shown in the pitch (11), the Hall of Fools (12) and a chocolate coin per twin code (8). Add the 1,000 kr dare (1) only if the team agrees and the security conditions are met. We'll build whichever prize line the team picks into the site, `web/` and the launch message, so they all say the same thing.
