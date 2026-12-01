<script lang="ts">
  export let label: string;
  export let value: string;
  export let colors: string[];
  export let onchange: (color: string) => void;
  let open = false;
</script>
<div class="picker">
  <button type="button" class="picker-trigger" aria-label={`Choose ${label}`} aria-expanded={open} onclick={() => open = !open}><span style={`background:${value}`}></span>{value}</button>
  {#if open}<div class="picker-popover" role="group" aria-label={`${label} picker`}>
    <label>Custom color<input aria-label={label} type="color" {value} oninput={e => onchange(e.currentTarget.value)} /></label>
    {#if colors.length}<span>Colors in project</span><div class="picker-swatches">{#each colors as color}<button type="button" aria-label={`Use ${label} ${color}`} title={color} style={`background:${color}`} onclick={() => { onchange(color); open = false; }}></button>{/each}</div>{/if}
    <button type="button" onclick={() => open = false}>Done</button>
  </div>{/if}
</div>
