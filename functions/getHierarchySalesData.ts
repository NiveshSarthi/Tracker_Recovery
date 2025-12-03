import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
    try {
        const base44 = createClientFromRequest(req);
        const user = await base44.auth.me();

        if (!user) {
            return Response.json({ error: 'Unauthorized' }, { status: 401 });
        }

        // Fetch all necessary data
        const [users, invitations, activities] = await Promise.all([
            base44.entities.User.list(),
            base44.entities.UserInvitation.filter({ status: 'accepted' }),
            base44.entities.SalesActivity.filter({})
        ]);

        // Combine users and invitations to get full team list
        const allUsers = [
            ...users,
            ...invitations
                .filter(inv => !users.some(u => u.email?.toLowerCase() === inv.email?.toLowerCase()))
                .map(inv => ({
                    id: inv.id,
                    email: inv.email,
                    full_name: inv.full_name || inv.email?.split('@')[0],
                    reports_to: null, // Invitations might not have this set yet, or we could add it to invitation schema later
                    department_id: inv.department_id
                }))
        ];

        // Helper to calculate metrics for a specific user
        const calculateMetrics = (userEmail) => {
            const userActivities = activities.filter(a => 
                a.user_email?.toLowerCase() === userEmail?.toLowerCase()
            );
            
            return {
                walk_ins: userActivities.filter(a => a.type === 'walk_in').length,
                closures: userActivities.filter(a => a.status === 'closed_won').length,
                total_revenue: userActivities
                    .filter(a => a.status === 'closed_won' && a.deal_value)
                    .reduce((sum, a) => sum + (Number(a.deal_value) || 0), 0)
            };
        };

        // Recursive function to build hierarchy
        const buildHierarchy = (managerEmail) => {
            const directReports = allUsers.filter(u => 
                u.reports_to?.toLowerCase() === managerEmail?.toLowerCase()
            );

            return directReports.map(report => {
                const selfMetrics = calculateMetrics(report.email);
                const subordinates = buildHierarchy(report.email);
                
                // Aggregate metrics from subordinates
                const teamMetrics = subordinates.reduce((acc, sub) => ({
                    walk_ins: acc.walk_ins + sub.team_metrics.walk_ins,
                    closures: acc.closures + sub.team_metrics.closures,
                    total_revenue: acc.total_revenue + sub.team_metrics.total_revenue
                }), { ...selfMetrics }); // Start with self metrics

                return {
                    user: {
                        id: report.id,
                        email: report.email,
                        full_name: report.full_name,
                        department_id: report.department_id
                    },
                    self_metrics: selfMetrics,
                    team_metrics: teamMetrics,
                    subordinates: subordinates
                };
            });
        };

        // Find top-level managers (those who report to no one, or whose manager is not in the list)
        // In a real scenario, you might want to start from a specific root or show all roots.
        // Here we find users whose 'reports_to' is empty.
        const rootUsers = allUsers.filter(u => !u.reports_to);

        const hierarchy = rootUsers.map(root => {
            const selfMetrics = calculateMetrics(root.email);
            const subordinates = buildHierarchy(root.email);
            
            const teamMetrics = subordinates.reduce((acc, sub) => ({
                walk_ins: acc.walk_ins + sub.team_metrics.walk_ins,
                closures: acc.closures + sub.team_metrics.closures,
                total_revenue: acc.total_revenue + sub.team_metrics.total_revenue
            }), { ...selfMetrics });

            return {
                user: {
                    id: root.id,
                    email: root.email,
                    full_name: root.full_name,
                    department_id: root.department_id
                },
                self_metrics: selfMetrics,
                team_metrics: teamMetrics,
                subordinates: subordinates
            };
        });

        return Response.json({ hierarchy });

    } catch (error) {
        return Response.json({ error: error.message }, { status: 500 });
    }
});