# Crateline Wholesale Storefront

## Build
- Replace the home placeholder with the Crateline bulk catalog using the supplied wireframe's information order and exact named catalog labels, but a polished navy/slate wholesale identity rather than its grey wireframe styling.
- Build the buyer journey: searchable/filterable product catalog, volume prices and case/pallet quantities, quick-order/SKU paste, retailer application and approval state, product details with sample requests, cart/MOQ tracking, freight selection, invoice/Net 30 or card choice, and order confirmation/history.
- Build an owner-only workspace for retailer approvals, incoming orders, and inventory. Keep it private with signed-in access and server-checked admin permissions.
- Persist retailer accounts, product inventory, samples, carts/orders, and approvals with Lovable Cloud. Add targeted tests for MOQ/tier pricing and admin-only actions.
- Use original product imagery, route-specific metadata, and the project's semantic design tokens; verify the core flow on desktop, tablet portrait/landscape, and phone.

## External setup and dependencies
- The business country is needed to rerun payment eligibility, and the owner email is needed to grant the first administrator access. Both details have been requested.
- Build and verify the cart, freight, order record, and invoice path while payment setup is pending. Only connect a card provider after eligibility is rerun and the user approves the recommended provider; if the outside service cannot be connected here, leave a clear, working order handoff rather than claim that payment was processed.
