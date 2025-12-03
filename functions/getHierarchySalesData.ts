import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
    try {
        const base44 = createClientFromRequest(req);
        const user = await base44.auth.me();

        if (!user) {
            return Response.json({ error: 'Unauthorized' }, { status: 401 });
        }

        // Fetch all necessary data
        const [departments, users, invitations, activities] = await Promise.all([
            base44.entities.Department.list(),
            base44.entities.User.list('-created_date', 2000),
            base44.entities.UserInvitation.filter({ status: 'accepted' }),
            base44.entities.SalesActivity.filter({}, '-date', 2000)
        ]);

        // Filter only sales department users
        const salesDeptIds = departments
            .filter(d => d.name?.toLowerCase().includes('sales'))
            .map(d => d.id);

        const hasSalesDept = salesDeptIds.length > 0;

        // Combine users and invitations to get full team list
        // If sales department exists, filter by it. Otherwise, include all users.
        const allUsers = [
            ...users.filter(u => !hasSalesDept || salesDeptIds.includes(u.department_id)),
            ...invitations
                .filter(inv => 
                    (!hasSalesDept || salesDeptIds.includes(inv.department_id)) && 
                    !users.some(u => u.email?.toLowerCase() === inv.email?.toLowerCase())
                )
                .map(inv => ({
                    id: inv.id,
                    email: inv.email,
                    full_name: inv.full_name || inv.email?.split('@')[0],
                    reports_to: null,
                    department_id: inv.department_id,
                    job_title: inv.job_title
                }))
        ];

        // Helper to calculate metrics for a specific user
        const calculateMetrics = (userEmail) => {
            const userActivities = activities.filter(a => 
                a.user_email?.toLowerCase() === userEmail?.toLowerCase() &&
                a.approval_status === 'approved' // Only count approved activities for KPI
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
                        department_id: report.department_id,
                        job_title: report.job_title
                    },
                    self_metrics: selfMetrics,
                    team_metrics: teamMetrics,
                    subordinates: subordinates
                };
            });
        };

        // Helper to build a complete node with metrics
        const buildNode = (u) => {
            const selfMetrics = calculateMetrics(u.email);
            const subordinatesList = buildHierarchy(u.email); // This builds full recursive children
            
            const teamMetrics = subordinatesList.reduce((acc, sub) => ({
                walk_ins: acc.walk_ins + sub.team_metrics.walk_ins,
                closures: acc.closures + sub.team_metrics.closures,
                total_revenue: acc.total_revenue + sub.team_metrics.total_revenue
            }), { ...selfMetrics });

            return {
                user: {
                    id: u.id,
                    email: u.email,
                    full_name: u.full_name,
                    department_id: u.department_id,
                    job_title: u.job_title
                },
                self_metrics: selfMetrics,
                team_metrics: teamMetrics,
                subordinates: subordinatesList
            };
        };

        let hierarchy = [];

        if (user.role === 'admin') {
            // Admins see the full tree from top-level roots
            const rootUsers = allUsers.filter(u => !u.reports_to || !allUsers.some(parent => parent.email?.toLowerCase() === u.reports_to?.toLowerCase()));
            hierarchy = rootUsers.map(buildNode);
        } else {
            // Regular users see: Manager -> Me -> Subordinates
            const currentUserNode = allUsers.find(u => u.email === user.email);
            
            if (currentUserNode) {
                const myNode = buildNode(currentUserNode);
                
                // Check for manager
                const managerNodeData = currentUserNode.reports_to 
                    ? allUsers.find(u => u.email?.toLowerCase() === currentUserNode.reports_to?.toLowerCase()) 
                    : null;

                if (managerNodeData) {
                    // Build manager node but force subordinates to ONLY be the current user
                    // We still calculate manager's *real* total metrics for context
                    const managerFullNode = buildNode(managerNodeData); 
                    
                    // Create a restricted version of manager node
                    hierarchy = [{
                        ...managerFullNode,
                        subordinates: [myNode] // Only show me under my manager
                    }];
                } else {
                    // No manager, just show me as root
                    hierarchy = [myNode];
                }
            }
        }

        return Response.json({ hierarchy });

    } catch (error) {
        return Response.json({ error: error.message }, { status: 500 });
    }
});