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
            base44.entities.UserInvitation.list('-created_date', 1000),
            base44.entities.SalesActivity.filter({}, '-date', 2000)
        ]);

        // Identify Admin and Sales departments for filtering roots later
        const relevantDeptIds = departments
            .filter(d => 
                d.name?.toLowerCase().includes('sales') || 
                d.name?.toLowerCase().includes('admin')
            )
            .map(d => d.id);

        // Combine ALL users and invitations to ensure the hierarchy tree is fully connected
        // We do NOT filter by department here to prevent breaking parent-child relationships
        // if a subordinate has a missing or different department.
        const allUsers = [
            ...users,
            ...invitations
                .filter(inv => !users.some(u => u.email?.toLowerCase() === inv.email?.toLowerCase()))
                .map(inv => ({
                    id: inv.id,
                    email: inv.email,
                    full_name: inv.full_name || inv.email?.split('@')[0],
                    reports_to: inv.reports_to,
                    department_id: inv.department_id,
                    job_title: inv.job_title,
                    user_category: inv.user_category || 'internal',
                    territory: inv.territory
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
                
                // Aggregate metrics: SELF + ALL SUBORDINATES (recursive rollup)
                const teamMetrics = subordinates.reduce((acc, sub) => ({
                    walk_ins: acc.walk_ins + sub.team_metrics.walk_ins,
                    closures: acc.closures + sub.team_metrics.closures,
                    total_revenue: acc.total_revenue + sub.team_metrics.total_revenue
                }), { 
                    walk_ins: selfMetrics.walk_ins,
                    closures: selfMetrics.closures,
                    total_revenue: selfMetrics.total_revenue
                });

                return {
                    user: {
                        id: report.id,
                        email: report.email,
                        full_name: report.full_name,
                        department_id: report.department_id,
                        job_title: report.job_title,
                        user_category: report.user_category || 'internal',
                        territory: report.territory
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
            
            // Team metrics = SELF + ALL SUBORDINATES (recursive rollup)
            const teamMetrics = subordinatesList.reduce((acc, sub) => ({
                walk_ins: acc.walk_ins + sub.team_metrics.walk_ins,
                closures: acc.closures + sub.team_metrics.closures,
                total_revenue: acc.total_revenue + sub.team_metrics.total_revenue
            }), { 
                walk_ins: selfMetrics.walk_ins,
                closures: selfMetrics.closures,
                total_revenue: selfMetrics.total_revenue
            });

            return {
                user: {
                    id: u.id,
                    email: u.email,
                    full_name: u.full_name,
                    department_id: u.department_id,
                    job_title: u.job_title,
                    user_category: u.user_category || 'internal',
                    territory: u.territory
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
            
            // Build the full hierarchy first
            hierarchy = rootUsers.map(buildNode);

            // Filter the roots to display only Sales/Admin trees
            // Note: We include roots if they are in relevant departments OR if they have subordinates (managers usually relevant)
            if (relevantDeptIds.length > 0) {
                hierarchy = hierarchy.filter(node => 
                    relevantDeptIds.includes(node.user.department_id) || 
                    // Also include if they have relevant subordinates, to avoid hiding mixed teams
                    node.subordinates.some(sub => relevantDeptIds.includes(sub.user.department_id))
                );
            }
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
                    // Build manager node
                    const managerFullNode = buildNode(managerNodeData); 
                    
                    // Show manager and all their subordinates (my peers)
                    hierarchy = [{
                        ...managerFullNode,
                        // Use the full list of subordinates calculated in buildNode
                        subordinates: managerFullNode.subordinates 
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