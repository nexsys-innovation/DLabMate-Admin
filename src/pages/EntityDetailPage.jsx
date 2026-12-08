import { useCachedQuery, QueryNotice } from "../hooks/useCachedQuery";
import React from 'react';
import { useParams } from 'react-router-dom';
import { apiRequest, apiUrl } from '../api';

const EntityDetailPage = ({ type }) => {
  const { id } = useParams(); const error = '';
  const query = useCachedQuery([type === 'lab' ? `/api/admin/labs/${id}` : `/api/admin/directory/clinics/${id}`], async () => {
    const data = await apiRequest(type === 'lab' ? `/api/admin/labs/${id}` : `/api/admin/directory/clinics/${id}`);
    return data;
  });
  const data = query.data ?? null;
  
  if (query.error && query.data === undefined) return <QueryNotice error={query.error} refresh={query.refresh} hasData={false} />;
  if (error && !data) return <div className="form-error">{error}</div>; if (!data) return <div className="loading-card">Loading account…</div>;
  const entity = data[type]; const name = type === 'lab' ? entity.labName : entity.clinicName; const email = type === 'lab' ? entity.email : entity.clinicEmail;
  const adminToken = localStorage.getItem('adminToken');
  const imgUrl = entity.profileImage ? apiUrl(`/api/auth/profile-image?accountId=${id}&type=${type}&token=${adminToken}`) : null;
  
  return <><QueryNotice error={query.error} refresh={query.refresh} hasData={query.data !== undefined} />
    <header className="admin-page-head">
      <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
        {imgUrl ? (
          <img src={imgUrl} alt="Profile" style={{ width: 64, height: 64, borderRadius: '50%', objectFit: 'cover' }} />
        ) : (
          <div style={{ width: 64, height: 64, borderRadius: '50%', background: '#eee', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '24px' }}>
            {type === 'lab' ? '🏢' : '🏥'}
          </div>
        )}
        <div><span className="eyebrow">{type} profile</span><h1>{name}</h1><p>{email}</p></div>
      </div>
      <span className={`status ${String(entity.registrationStatus).toLowerCase().replaceAll(' ', '-')}`}>{entity.registrationStatus}</span>
    </header>
    <div className="detail-grid"><section className="data-panel"><h2>Account details</h2><dl><dt>Location</dt><dd>{entity.location}</dd><dt>Contact</dt><dd>{entity.contactNumber}</dd><dt>Account status</dt><dd>{entity.status}</dd><dt>Joined</dt><dd>{new Date(entity.createdAt).toLocaleDateString()}</dd></dl></section>
      <section className="data-panel"><h2>Case activity</h2><div className="case-counts"><div><strong>{data.caseCounts.total}</strong><span>Total</span></div><div><strong>{data.caseCounts.regular}</strong><span>Regular</span></div><div><strong>{data.caseCounts.surgical}</strong><span>Surgical</span></div></div></section></div>
    {type === 'lab' && Array.isArray(data.team) && (
      <section className="data-panel">
        <h2>Team</h2>
        {data.staffLimit && <p>Staff: {data.staffLimit.used} of {data.staffLimit.allowed}{data.staffLimit.overLimit ? ' (over the plan limit)' : ''}</p>}
        {data.team.length ? (
          <table className="data-table">
            <thead><tr><th>Name</th><th>Login</th><th>Role</th><th>Status</th><th>Last login</th></tr></thead>
            <tbody>
              {data.team.map((member) => (
                <tr key={member.membershipId}>
                  <td>{member.name || '—'}</td>
                  <td>{member.email || (member.username ? `Username: ${member.username}` : '—')}</td>
                  <td>{member.roleLabel}</td>
                  <td>{member.status}</td>
                  <td>{member.lastLoginAt ? new Date(member.lastLoginAt).toLocaleDateString() : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p>No owner login yet (this lab has not signed in since team accounts were introduced).</p>}
      </section>
    )}
    <section className="data-panel"><h2>Verification history</h2>{data.verificationHistory.length ? data.verificationHistory.map((submission) => <div className="history-row" key={submission._id}><span>Submission {submission.version}</span><span className={`status ${submission.status.toLowerCase().replaceAll(' ', '-')}`}>{submission.status}</span><span>{new Date(submission.submittedAt).toLocaleString()}</span></div>) : <p>No submissions yet.</p>}</section></>;
};
export default EntityDetailPage;
