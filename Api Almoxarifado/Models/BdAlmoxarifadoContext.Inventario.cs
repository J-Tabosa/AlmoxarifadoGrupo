using Microsoft.EntityFrameworkCore;

namespace Api_Almoxarifado.Models;

public sealed class InventarioLocalizacao
{
    public int IdInventario { get; set; }
    public int IdLocalizacao { get; set; }
}

public sealed class InventarioContagem
{
    public int IdInventario { get; set; }
    public int IdLocalizacao { get; set; }
    public int IdItem { get; set; }
    public long SaldoSistema { get; set; }
    public long SaldoTotal { get; set; }
    public int? SaldoFisico { get; set; }
    public string? Observacao { get; set; }
}

public partial class BdAlmoxarifadoContext
{
    public DbSet<InventarioLocalizacao> InventarioLocalizacoes => Set<InventarioLocalizacao>();
    public DbSet<InventarioContagem> InventarioContagens => Set<InventarioContagem>();

    partial void OnModelCreatingPartial(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<InventarioLocalizacao>(e =>
        {
            e.ToTable("inventario_localizacao");
            e.HasKey(x => new { x.IdInventario, x.IdLocalizacao });
            e.Property(x => x.IdInventario).HasColumnName("idinventario");
            e.Property(x => x.IdLocalizacao).HasColumnName("idlocalizacao");
            e.HasOne<Inventario>().WithMany().HasForeignKey(x => x.IdInventario).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<Localizacao>().WithMany().HasForeignKey(x => x.IdLocalizacao).OnDelete(DeleteBehavior.Restrict);
        });
        modelBuilder.Entity<InventarioContagem>(e =>
        {
            e.ToTable("inventario_contagem");
            e.HasKey(x => new { x.IdInventario, x.IdLocalizacao, x.IdItem });
            e.Property(x => x.IdInventario).HasColumnName("idinventario");
            e.Property(x => x.IdLocalizacao).HasColumnName("idlocalizacao");
            e.Property(x => x.IdItem).HasColumnName("iditem");
            e.Property(x => x.SaldoSistema).HasColumnName("saldo_sistema");
            e.Property(x => x.SaldoTotal).HasColumnName("saldo_total");
            e.Property(x => x.SaldoFisico).HasColumnName("saldo_fisico");
            e.Property(x => x.Observacao).HasColumnName("observacao").HasMaxLength(500);
            e.HasOne<InventarioLocalizacao>().WithMany().HasForeignKey(x => new { x.IdInventario, x.IdLocalizacao }).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<Item>().WithMany().HasForeignKey(x => x.IdItem).OnDelete(DeleteBehavior.Restrict);
        });
    }

    // Inventários sem escopo explícito (anteriores à migração) ainda bloqueiam o endereço original.
    public IQueryable<int> LocalizacoesBloqueadas()
    {
        var abertos = Inventarios.Where(i => i.DatahoraFim == null);
        var escopo = from local in InventarioLocalizacoes
                     join i in abertos on local.IdInventario equals i.Idinventario
                     select local.IdLocalizacao;
        return escopo.Union(abertos.Where(i => !InventarioLocalizacoes.Any(l => l.IdInventario == i.Idinventario))
            .Select(i => i.Idlocalizacao));
    }
}
