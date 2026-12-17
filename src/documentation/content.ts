// Public help content. Only describe shipped controls; never include tenant records.
export type DocSection = {
  id: string
  title: string
  paragraphs?: string[]
  steps?: string[]
  bullets?: string[]
  note?: { label: 'Note' | 'Important' | 'Tip'; text: string }
}
export type DocArticle = {
  slug: string
  title: string
  summary: string
  group: string
  keywords: string
  sections: DocSection[]
  related?: string[]
}
export const docsGroups = ['Get started', 'Restaurant owners', 'Restaurant managers', 'Customers', 'Platform administrators', 'Help and troubleshooting'] as const

export const docs: DocArticle[] = [
  {
    slug: 'overview', group: 'Get started', title: 'FairPrice documentation',
    summary: 'Learn to register a restaurant, manage daily service, and order from a digital menu.',
    keywords: 'getting started quickstart restaurant os user guide help roles',
    sections: [
      { id: 'how-fairprice-works', title: 'How FairPrice works', paragraphs: ['FairPrice is a restaurant management system for publishing menus, receiving customer orders, coordinating kitchen and floor service, recording payments, and reviewing business records.'],
        steps: ['Create an account and submit a restaurant registration for platform review.', 'After approval, set up your restaurant, menu, tables and staff in the owner workspace.', 'Share your public restaurant menu or place table QR codes where guests can scan them.', 'Managers process incoming orders, coordinate preparation, complete handoff and record received payments.'] },
      { id: 'workspace-access', title: 'Understand workspace access', bullets: ['**Restaurant owner:** Manages the restaurant catalogue, layout, invitations, settings and business records.', '**Restaurant manager:** Processes service and payment tasks allowed by the assigned restaurant permissions.', '**Customer:** Browses a restaurant’s public menu and orders through its ordering pages; no staff access is required.', '**Platform administrator:** Reviews restaurant registrations and manages permitted platform records.'],
        note: { label: 'Note', text: 'Your account and the restaurant’s status determine what you can open and which actions are available.' } },
    ],
    related: ['register-restaurant', 'account-access', 'place-order'],
  },
  {
    slug: 'register-restaurant', group: 'Get started', title: 'Register your restaurant',
    summary: 'Create an account, submit your restaurant details and check the application decision.',
    keywords: 'signup sign up onboarding application verification approval restaurant registration slug',
    sections: [
      { id: 'before-you-begin', title: 'Before you begin', bullets: ['Use an email address you control.', 'Prepare the restaurant name, owner name, contact details and a proposed public menu URL slug.', 'A URL slug is the unique address segment customers use to reach your restaurant menu.'] },
      { id: 'submit-application', title: 'Submit a registration application', steps: ['From the FairPrice home page, select **Get started** or **Register your restaurant**.', 'Complete the account form. Open the email confirmation link, then sign in.', 'From your dashboard, select **Register your restaurant**.', 'Enter your restaurant and owner details. Check your proposed public URL slug and account email; add location details if needed.', 'Review **Application summary** and select **Submit for approval**.'] },
      { id: 'check-status', title: 'Check application status', paragraphs: ['Sign in to see the latest application status. Use the available refresh control to check again.'], bullets: ['**Verification pending:** The platform team is verifying your details.', '**Approval pending:** Your application is waiting for a decision.', '**More information required:** Contact the platform team about the requested details.', '**Approved:** Follow the available workspace entry and complete setup.', '**Rejected:** Review the supplied reason and contact the platform team if you need guidance.'], note: { label: 'Important', text: 'Registration does not immediately publish a menu. If submission fails, check your application status before retrying to avoid duplicate applications.' } },
    ],
    related: ['account-access', 'menu-and-categories', 'tables-and-qr'],
  },
  {
    slug: 'account-access', group: 'Get started', title: 'Sign in and manage your account',
    summary: 'Access your workspace, accept an invitation, recover your password and update your profile.',
    keywords: 'login logout password email invite sign in authentication locked permissions access profile',
    sections: [
      { id: 'sign-in', title: 'Sign in to FairPrice', steps: ['Open **Sign in** from the FairPrice home page.', 'Enter your account email and password.', 'Select the sign-in button. Your account and permissions determine your available workspace.'], note: { label: 'Tip', text: 'Use Keep me signed in only on a device you trust. Sign out when using a shared restaurant computer.' } },
      { id: 'accept-invitation', title: 'Accept a manager invitation', steps: ['Open the invitation or follow the sign-in instructions provided by your restaurant owner.', 'Sign in using the email address connected to the invitation.', 'Review the invitation and accept it using the available action.', 'Open the manager workspace after access is granted.'], note: { label: 'Note', text: 'An invitation may expire or be revoked. Ask your owner to check its status if you cannot accept it.' } },
      { id: 'recover-password', title: 'Recover your password', steps: ['On the sign-in page, select the password recovery option.', 'Enter the email linked to your account and request a reset.', 'Open the recovery email and follow its instructions to set a new password.', 'Return to sign in using the new password.'] },
      { id: 'profile-and-appearance', title: 'Update your profile and appearance', paragraphs: ['Owners can update their profile in **Settings**. Managers can use **My Account**. Use the available controls to save your name or change your profile photo.', 'In a workspace, select **Workspace appearance** near your profile to choose light, dark or the system theme. Open **Help & FAQ** for workspace shortcuts.'] },
    ],
    related: ['register-restaurant', 'staff-and-managers', 'troubleshooting'],
  },
  {
    slug: 'menu-and-categories', group: 'Restaurant owners', title: 'Manage your menu and categories',
    summary: 'Create categories, publish menu items, set prices and control availability.',
    keywords: 'catalogue inventory food menu category price image modifiers add-ons happy hour dietary sold out publish',
    sections: [
      { id: 'create-category', title: 'Create a menu category', steps: ['In the owner workspace, open **Menu & Categories**.', 'Open the category creation control.', 'Enter a category name and optional description, then save your changes.'] },
      { id: 'create-menu-item', title: 'Create or edit a menu item', steps: ['In **Menu & Categories**, open the add-item control or edit an existing item.', 'Enter the item name, category, price and description.', 'Optional: Add a menu image, dietary badges, happy-hour details or modifier choices.', 'Set **Available to order** and **Published** to match how the item should appear to customers.', 'Select **Save changes** and verify the saved item in the catalogue.'], note: { label: 'Important', text: 'If an image upload fails after the item saves, refresh and check the existing item before trying again.' } },
      { id: 'find-and-update-items', title: 'Find and update menu items', paragraphs: ['Use **Search menu**, **Category filter** and **Availability filter**. Use the available grid or card editing actions to update items.'],
        bullets: ['Published items can appear on the public menu. Availability controls whether customers can order an item.', 'Specify modifiers and required choices carefully. Customers must select required options before adding the item to their cart.', 'Review the public menu using your restaurant’s actual menu URL before sharing it with customers.'] },
    ],
    related: ['tables-and-qr', 'place-order', 'staff-and-managers'],
  },
  {
    slug: 'tables-and-qr', group: 'Restaurant owners', title: 'Set up tables, seats and QR codes',
    summary: 'Configure your dining layout and create valid table or seat QR codes for dine-in ordering.',
    keywords: 'table seat qr code scan print download revoke active dining room occupancy reservation',
    sections: [
      { id: 'configure-dining-layout', title: 'Configure your dining layout', steps: ['Open **Tables & Seats** in the owner workspace.', 'Add a table with its name and capacity. Set its active state.', 'Add seats to the corresponding table if your restaurant uses assigned seats.', 'Save your changes and check that the layout matches your dining area.'] },
      { id: 'generate-qr-code', title: 'Generate a QR code', steps: ['Open **QR Codes**.', 'Use the generation control. Select the correct table and, if needed, a seat.', 'Generate the QR code and download it while the generated code is available.', 'Print or display the code at its assigned location. Scan it with a phone to confirm the destination and table before customer use.'], note: { label: 'Important', text: 'Previously generated secret tokens cannot be recovered. If you lose a code or it is no longer valid, use the available revoke and generate controls. Replace old printed codes.' } },
      { id: 'activation-and-activity', title: 'Understand table and seat status', paragraphs: ['An active table or seat means it is configured for use. It does not confirm that a guest is physically present.', 'The table monitor reports activity from loaded orders rather than live occupancy. A reservation or shift calendar is not available in the production workspace.'] },
    ],
    related: ['menu-and-categories', 'kitchen-and-floor', 'place-order'],
  },
  {
    slug: 'staff-and-managers', group: 'Restaurant owners', title: 'Invite managers and manage access',
    summary: 'Send an invitation, adjust pending access and remove manager access when needed.',
    keywords: 'staff managers invitation roles permission preset send revoke remove access team',
    sections: [
      { id: 'invite-manager', title: 'Invite a manager', steps: ['Open **Staff & Managers**.', 'Select **Add staff**.', 'Enter the person’s full name and email.', 'Select the permission preset appropriate for their job.', 'Select **Send invitation**. Review the result for delivery or sign-in instructions.'] },
      { id: 'manage-invitations', title: 'Manage pending invitations', steps: ['Use the search and invitation-status filters to find the record.', 'For a pending invitation, select **Edit** to adjust the name or permission preset, or **Revoke** to cancel the invitation.', 'Review and confirm the action. Refresh to check the updated status.'] },
      { id: 'remove-access', title: 'Remove manager access', steps: ['Find the accepted invitation linked to the manager.', 'Select **Remove access** and review the confirmation.', 'Confirm only when the manager should no longer have access.'], note: { label: 'Note', text: 'This view contains invitation records, not a complete real-time staff roster. Available actions depend on your permission and the record status.' } },
    ],
    related: ['account-access', 'manage-orders', 'troubleshooting'],
  },
  {
    slug: 'orders-and-reports', group: 'Restaurant owners', title: 'Review orders, payments and sales reports',
    summary: 'Use the overview, order records, payments and sales reports without confusing order value with revenue.',
    keywords: 'analytics dashboard gross net revenue charts daily totals reports sales order history CSV finance payment data',
    sections: [
      { id: 'review-overview', title: 'Review your restaurant overview', steps: ['Open **Overview** in the owner workspace.', 'Select an available business date range or enter a custom range.', 'Review the order count, gross order value and available chart details.'], note: { label: 'Important', text: 'The overview filters the latest 50 loaded orders, not all historical orders. Gross order value excludes rejected and cancelled records; it is not confirmed or collected revenue.' } },
      { id: 'review-orders-and-payments', title: 'Review order and payment records', paragraphs: ['Open **Orders & Customers** to inspect available order records. Open **Payments** to review recorded customer payments, separate from subscription invoices. Use the available date, status and search controls.'],
        note: { label: 'Note', text: 'Order item details are not supplied to the owner workspace. Managers can view the supplied order items in their order workspace.' } },
      { id: 'export-sales-reports', title: 'Review and export sales reports', steps: ['Open **Sales Reports**.', 'Select the date range and review the loaded records and displayed totals.', 'Use the available CSV or print/export controls to save the report.', 'Reconcile the report with your actual receipts and accounting records before relying on it for financial decisions.'], note: { label: 'Important', text: 'Sales and payment reports use limited loaded snapshots and different date rules. Served or collected order value is not proof of payment settlement. Complete historical revenue, regional customer totals and live occupancy are not available.' } },
    ],
    related: ['record-payments', 'billing-and-settings', 'troubleshooting'],
  },
  {
    slug: 'billing-and-settings', group: 'Restaurant owners', title: 'Manage billing and restaurant settings',
    summary: 'Review subscription records, update restaurant details and manage an optional point-of-sale connection.',
    keywords: 'subscription plan invoices billing settings restaurant logo currency timezone POS connection webhook profile',
    sections: [
      { id: 'review-subscription', title: 'Review your subscription and invoices', steps: ['Open **Subscription & Billing**.', 'Review the current plan, subscription status and available invoice records.', 'Use **Refresh billing** if information is unavailable. If a plan change is offered, review its terms and confirmation before proceeding.'], note: { label: 'Important', text: 'Confirm pricing with the platform team during onboarding. A recorded PAID invoice or subscription status does not establish that money settled with a payment provider.' } },
      { id: 'update-restaurant', title: 'Update restaurant settings', steps: ['Open **Settings**.', 'Review the restaurant name, URL slug, phone, address, timezone and currency.', 'Make the intended changes and select **Save settings**.', 'If the public menu URL changes, update the links you share with customers.'] },
      { id: 'configure-pos', title: 'Review point-of-sale settings', paragraphs: ['A point-of-sale (POS) connection is optional. The available controls depend on your restaurant. Configure a supported connector only with the correct provider details and authorization.', 'Use **Save POS settings** and, when available, **Test connection**. Testing may contact your configured provider. Keep credentials private.'], note: { label: 'Note', text: 'The existence of a connector setting does not guarantee a working external integration. Confirm connectivity with the provider and platform team.' } },
    ],
    related: ['orders-and-reports', 'account-access', 'troubleshooting'],
  },
  {
    slug: 'manage-orders', group: 'Restaurant managers', title: 'Process incoming and active orders',
    summary: 'Review customer orders, accept or reject them and update the service status.',
    keywords: 'manager orders incoming accepted preparing ready served collected rejected cancelled ticket status history',
    sections: [
      { id: 'review-incoming', title: 'Review incoming orders', steps: ['Sign in to the manager workspace.', 'Open **Incoming Orders** and select an order to inspect its items, notes, location and status.', 'Accept or reject the order using the available action. Follow any confirmation and reason requirements.', 'Open **Active Orders** to follow the accepted orders.'] },
      { id: 'update-status', title: 'Update the order status', paragraphs: ['The ordinary service flow progresses from received to accepted, preparing and ready, then served for dine-in orders or collected for remote orders.'],
        steps: ['Open the accepted order when preparation actually begins.', 'Use the available preparation action to mark it as preparing.', 'Mark the order ready when the kitchen has completed it.', 'After handoff, select **Mark served** or **Mark collected**, as appropriate.'], note: { label: 'Important', text: 'Only change status to reflect actual service. Available transitions depend on the order state and your permissions. Do not use an order status as evidence of payment.' } },
      { id: 'review-history', title: 'Review order history', paragraphs: ['Open **Order History** to search and filter the loaded records. Open order details to review the supplied items and relevant status. Refresh if the snapshot is stale.'] },
    ],
    related: ['kitchen-and-floor', 'record-payments', 'troubleshooting'],
  },
  {
    slug: 'kitchen-and-floor', group: 'Restaurant managers', title: 'Coordinate kitchen and floor service',
    summary: 'Use the kitchen lanes, ready queue, stock controls and table monitor during service.',
    keywords: 'kitchen coordination kanban floor ready to serve sold out stock availability 86 table seat active orders',
    sections: [
      { id: 'kitchen-queue', title: 'Use the kitchen coordination board', steps: ['Open **Kitchen Coordination**.', 'Review accepted, preparing and ready tickets. Filter by lane when needed.', 'Read the order items and kitchen notes before starting preparation.', 'Use the available action to advance each ticket when the corresponding task is complete.'] },
      { id: 'ready-queue', title: 'Complete ready orders', steps: ['Open **Ready to Serve**.', 'Verify the order reference and table or remote collection details.', 'Complete the handoff and update the order to served or collected using the permitted action.'] },
      { id: 'stock-and-floor', title: 'Monitor availability and table activity', paragraphs: ['Use the available stock or sold-out control to mark items unavailable or back in stock when appropriate.', 'Open **Table & Seat Monitor** to search configured tables or seats and review linked active orders. Open a linked order for detail.'], note: { label: 'Note', text: 'No loaded active order does not mean an empty table. The monitor is an order-linked snapshot, not a physical occupancy sensor.' } },
    ],
    related: ['manage-orders', 'tables-and-qr', 'record-payments'],
  },
  {
    slug: 'record-payments', group: 'Restaurant managers', title: 'Record customer payments and find customers',
    summary: 'Record a received payment against an eligible order and look up loaded customer records.',
    keywords: 'payment recording cash mobile money card physical payment customer lookup amount receipt reference confirmed',
    sections: [
      { id: 'record-payment', title: 'Record a payment already received', steps: ['Open **Payment Recording** in the manager workspace, or use **Payments** in the owner workspace.', 'Select an eligible order and verify its reference and outstanding details.', 'Choose the actual payment method. Enter the received amount and the reference, if available.', 'Select **Record payment**. Check the resulting record before attempting another payment entry.'], note: { label: 'Important', text: 'Recording a payment is not a new charge. Only record funds actually received. A recorded confirmation does not independently establish provider settlement.' } },
      { id: 'look-up-customer', title: 'Find a customer record', steps: ['Open **Customer Lookup**.', 'Use the available search and filters to locate the supplied customer records.', 'Review only the details needed to support the customer or order.'], note: { label: 'Note', text: 'Use customer information only for authorized restaurant operations. Search results are limited to the loaded and permitted records.' } },
    ],
    related: ['manage-orders', 'orders-and-reports', 'pay-and-track'],
  },
  {
    slug: 'place-order', group: 'Customers', title: 'Browse a menu and place an order',
    summary: 'Use a table QR code or the restaurant menu link, customize items and check out.',
    keywords: 'customer menu qr dine in remote pickup delivery cart order modifier allergy dietary loyalty checkout',
    sections: [
      { id: 'open-menu', title: 'Open the restaurant menu', steps: ['For dine-in service, scan the QR code at your table or seat. For a remote order, open the restaurant’s shared menu link.', 'Check that the restaurant name and, for dine-in service, the table or seat are correct.', 'Use search, category and dietary filters to find menu items.'] },
      { id: 'add-items', title: 'Add items to your cart', steps: ['Select an item to review its details and price.', 'Choose required modifiers or add-ons. Add quantity and kitchen notes when needed.', 'Add the item to your cart. Use **View cart** to review items, quantities and the total.', 'When ready, continue to checkout.'], note: { label: 'Note', text: 'For allergies, confirm your requirements with the restaurant. A dietary label or note is not a guarantee against cross-contact.' } },
      { id: 'checkout', title: 'Choose dine-in or remote checkout', steps: ['Select **Dine in** when you scanned a valid table QR code, or **Remote order** for a remote order.', 'For a remote order, enter the required name and phone number. Choose **Pickup** or **Delivery** when offered.', 'If delivery is selected, enter the required address and any requested location details. Review the order total and notes.', 'Select **Place dine-in order** or **Continue to payment**, as appropriate. Wait for the result and keep your order reference.'], note: { label: 'Important', text: 'A dine-in order requires a valid table QR code. Remote orders may require payment before collection. If ordering is unavailable, ask the restaurant for assistance.' } },
    ],
    related: ['pay-and-track', 'troubleshooting'],
  },
  {
    slug: 'pay-and-track', group: 'Customers', title: 'Pay for and track your order',
    summary: 'Review available payment options, keep your reference and check the progress of an order.',
    keywords: 'customer pay now card mobile money payment pending failed confirmation order tracking status reference',
    sections: [
      { id: 'pay-order', title: 'Complete a payment', steps: ['From your order confirmation or checkout, open the payment option when required.', 'Review the order total and the available payment methods, such as Mobile Money or Card Checkout if offered.', 'Follow the displayed provider instructions and wait for the payment result.', 'Keep the order reference and your payment receipt.'], note: { label: 'Important', text: 'Do not pay again just because confirmation is delayed. Verify the existing transaction with the restaurant or provider first, particularly if money has already left your account.' } },
      { id: 'track-order', title: 'Track your order', steps: ['Open the tracking link from the order confirmation, or use the restaurant’s order tracking page.', 'Enter the order reference when requested.', 'Review the displayed order and payment status. Check again if the order is still in progress.'], paragraphs: ['Order processing and payment confirmation are separate. Contact the restaurant if the status does not match your receipt or actual service.'] },
    ],
    related: ['place-order', 'troubleshooting'],
  },
  {
    slug: 'review-restaurants', group: 'Platform administrators', title: 'Review registrations and tenant accounts',
    summary: 'Review restaurant applications and manage tenant status using authorized platform actions.',
    keywords: 'platform administrator review registration approval approve reject request information tenant suspended closed',
    sections: [
      { id: 'review-application', title: 'Review a restaurant application', steps: ['Sign in with an authorized platform account.', 'Open **Registration Approvals**. Search or filter the loaded applications.', 'Select a record to review its submitted details and current status.', 'If the application is eligible for a decision, choose the appropriate approve, request-information or reject action. Supply required details or reasons.', 'Review the separate confirmation before submitting the decision. Refresh and check the record.'], note: { label: 'Note', text: 'Only the application states and actions permitted by the existing workflow can receive a decision.' } },
      { id: 'manage-tenant', title: 'Manage a tenant account', steps: ['Open **Tenant Accounts** and find the restaurant.', 'Open its details and review the current tenant status.', 'Use an authorized status action only when the change is appropriate. Read the confirmation carefully.', 'Refresh to verify the updated status.'], note: { label: 'Important', text: 'Suspension or closure can prevent customers and staff from operating the workspace. Follow your platform’s authorization and review process before changing access.' } },
    ],
    related: ['platform-operations', 'register-restaurant', 'troubleshooting'],
  },
  {
    slug: 'platform-operations', group: 'Platform administrators', title: 'Manage platform operations',
    summary: 'Review plans, billing, platform access, support, health and audit records.',
    keywords: 'platform admin super administrator plan subscription invoice revenue platform users support system health audit logs access',
    sections: [
      { id: 'plans-and-billing', title: 'Review plans and subscription records', bullets: ['**Subscription Plans:** Review plan records and use available authorized edit controls.', '**Subscriptions:** Review the loaded subscription statuses and their associated restaurants.', '**Billing & Revenue:** Review invoice records and recorded amounts by currency. Reconcile with independent settlement records.'], note: { label: 'Important', text: 'The platform overview and billing totals summarize loaded records, not complete or independently verified collections.' } },
      { id: 'platform-access', title: 'Review platform access', paragraphs: ['Open **Platform Users** if your assigned permissions allow it. The platform directory and invitation actions require the existing super administrator authority.', 'Use only authorized invitation roles and review each permission change before submitting it. Do not share accounts or credentials.'] },
      { id: 'health-support-audit', title: 'Review health, support and audit information', bullets: ['**Support:** Review the available help and platform information. A support ticket API is not available.', '**System Health:** Review supplied service and connector metadata; distinguish a failed read from an empty snapshot.', '**Security & Audit:** Review the available audit records and use the provided filters or exports.'], note: { label: 'Note', text: 'The system health page is not an uptime guarantee. Available records do not provide complete monitoring coverage.' } },
    ],
    related: ['review-restaurants', 'billing-and-settings', 'troubleshooting'],
  },
  {
    slug: 'troubleshooting', group: 'Help and troubleshooting', title: 'Troubleshoot common issues',
    summary: 'Resolve common sign-in, access, menu, payment, and data-loading problems.',
    keywords: 'help faq error invalid qr inactive table not live permission denied forgot password unavailable offline refresh duplicate support contact',
    sections: [
      { id: 'access-issues', title: 'Cannot sign in or open a workspace', bullets: ['Verify your account email and complete any email confirmation. Use password recovery if needed.', 'If access is denied or restricted, ask the restaurant owner or platform team to verify your assigned permissions and account status.', 'If the restaurant is not live, follow the available setup or activation instructions. Do not attempt to bypass the restriction.'] },
      { id: 'ordering-issues', title: 'Cannot open a menu or place an order', bullets: ['If a QR code is invalid, ask staff for the correct active table code. Do not use another table’s QR code.', 'If an item is unavailable, ask the restaurant about alternatives.', 'If remote or dine-in ordering is unavailable, confirm that the restaurant is accepting that order type before retrying.'] },
      { id: 'failed-operations', title: 'A save, order, or payment did not complete', bullets: ['Read the error, check your connection and use the available refresh or retry control.', 'If a submission may have succeeded, inspect the existing record before retrying. Avoid duplicate registrations, orders and payment records.', 'For payment uncertainty, keep your reference and provider receipt; check before attempting another payment.'] },
      { id: 'get-help', title: 'Get help', paragraphs: ['Signed-in staff can use **Help & FAQ** in the workspace. For access and restaurant operations, contact your restaurant owner. For application or platform-account questions, contact your existing platform team.', 'Provide the affected page, approximate time, error message and relevant order or application reference when you request help. Never send passwords, access tokens or full payment card details.'] },
    ],
    related: ['account-access', 'place-order', 'pay-and-track'],
  },
]
export const docPath = (slug: string) => slug === 'overview' ? '/docs' : '/docs/' + slug
