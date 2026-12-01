<script lang="ts">
	import * as m from '#lib/paraglide/messages.js';
	import type { Standing } from '#lib/host.js';
	let { rows }: { rows: Standing[] } = $props();
</script>

<section aria-labelledby="standings-title" data-testid="standings">
	<h2 id="standings-title">{m.board()}</h2>
	{#if rows.length}
		<table aria-labelledby="standings-title">
			<thead>
				<tr>
					<th scope="col">{m.rank()}</th><th scope="col">{m.player()}</th><th scope="col">
						{m.score()}
					</th>
				</tr>
			</thead>
			<tbody>
				{#each rows as row (row.participantId)}
					{@const name = row.anonymousNumber
						? `${m.player()} ${row.anonymousNumber}`
						: row.displayName}
					<tr class:current={row.isCurrentUser}>
						<td>{row.rank ?? '—'}</td><th scope="row">
							<div class="member">
								<span class="avatar" aria-hidden="true">
									{name
										.trim()
										.split(/\s+/)
										.slice(0, 2)
										.map((part) => part[0])
										.join('')
										.toUpperCase()}
								</span><span class="name">{name}</span>{#if row.isCurrentUser}
									<small>{m.you()}</small>{/if}
							</div>
						</th><td>{row.bestScore ?? '—'}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	{:else}<p>{m.empty()}</p>{/if}
</section>

<style>
	section {
		margin-top: 1.8rem;
	}
	h2 {
		font-weight: 800;
		font-size: 1.35rem;
		margin-bottom: 0.6rem;
	}
	table {
		border-collapse: collapse;
		width: 100%;
		font-variant-numeric: tabular-nums;
	}
	td,
	th {
		padding: 0.6rem 0.45rem;
		text-align: left;
		border-block-end: 1px solid var(--border);
	}
	thead th {
		font-size: 0.78rem;
		color: var(--muted-foreground);
	}
	th:last-child,
	td:last-child {
		text-align: right;
	}
	tbody th {
		font-weight: 500;
		overflow-wrap: anywhere;
	}
	.current {
		background: var(--secondary);
	}
	small {
		font-weight: 700;
	}
	table {
		table-layout: fixed;
	}
	thead th:first-child {
		width: 3.5rem;
	}
	thead th:last-child {
		width: 4rem;
	}
	.member {
		display: flex;
		align-items: center;
		gap: 0.65rem;
		min-width: 0;
	}
	.avatar {
		display: grid;
		place-content: center;
		flex: none;
		border-radius: 100%;
		width: 2.5rem;
		height: 2.5rem;
		background: var(--secondary);
		font-weight: 700;
	}
	.name {
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	small {
		border: 1px solid var(--border);
		border-radius: 1rem;
		padding: 0.12rem 0.4rem;
	}
	tbody td:last-child {
		font-weight: bold;
	}
	@media (max-width: 360px) {
		.member {
			gap: 0.35rem;
		}
		.avatar {
			width: 1.8rem;
			height: 1.8rem;
			font-size: 0.8rem;
		}
	}
</style>
