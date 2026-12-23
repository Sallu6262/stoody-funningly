# Release checklist

## Pull request and isolated preview
- Confirm release branch, CI test/build and the three browser jobs on the exact reviewed SHA.
- Confirm the Netlify deploy preview shows Practice edition, has no school credentials and serves no assessment API. Exercise all three locations and both endings.
- Check mobile safe areas and keyboard, focus, mute, feedback and reduced motion. Verify load time, five-minute frame samples, touch and keyboard behavior on real reference hardware.
- Check generated likeness, story and captions, required notices and domain naming with the owner. The existing Netlify hostname and historical MIT copyright remain intentionally unchanged.
- Record code review disposition and any residual risks in PROGRESS.md.

## Separate release gates
- Obtain explicit owner approval before any merge, live Sheets work or production publish. Keep automatic production deployment paused during any authorized cutover.
- Validate the new adapter on a fresh isolated staging workbook, including manual review, rejection, recovery, classroom traffic and access separation. Verify client assets contain no private content.
- Review existing sessions and arrange a controlled transition. Keep old records private and unchanged. The new service cannot reuse old credentials or old schema by assumption.
- Verify matching gateway, script version and question snapshot, provider limits and retention policy. Pin the previous Netlify deploy for rollback. Confirm the production hostname, redirect plan and storage implications.
- Only after sign-off publish the matching version, smoke-test with approved synthetic accounts and monitor service errors. For rollback restore the prior deployment and its matching backend configuration. For content-only rollback reactivate the prior snapshot. Never rewrite history.
