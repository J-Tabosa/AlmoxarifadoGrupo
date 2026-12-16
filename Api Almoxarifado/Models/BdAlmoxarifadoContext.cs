using System;
using System.Collections.Generic;
using Microsoft.EntityFrameworkCore;
using Pomelo.EntityFrameworkCore.MySql.Scaffolding.Internal;

namespace Api_Almoxarifado.Models;

public partial class BdAlmoxarifadoContext : DbContext
{
    public BdAlmoxarifadoContext()
    {
    }

    public BdAlmoxarifadoContext(DbContextOptions<BdAlmoxarifadoContext> options)
        : base(options)
    {
    }

    public virtual DbSet<Categorium> Categoria { get; set; }

    public virtual DbSet<Endereco> Enderecos { get; set; }

    public virtual DbSet<Entradum> Entrada { get; set; }

    public virtual DbSet<Estoque> Estoques { get; set; }

    public virtual DbSet<Fornecedor> Fornecedors { get; set; }

    public virtual DbSet<Funcionario> Funcionarios { get; set; }

    public virtual DbSet<Item> Items { get; set; }

    public virtual DbSet<Localizacao> Localizacaos { get; set; }

    public virtual DbSet<Requisicao> Requisicaos { get; set; }

    public virtual DbSet<RequisicaoItem> RequisicaoItems { get; set; }

   public virtual DbSet<Setor> Setors { get; set; }

    public virtual DbSet<Divergencium> Divergencia { get; set; }

    public virtual DbSet<Inventario> Inventarios { get; set; }
    public DbSet<AlertaBanco> Alertas { get; set; }
    public DbSet<ContramedidaBanco> Contramedidas { get; set; }
    public DbSet<PlantaConfig> Plantas { get; set; }

    protected override void OnConfiguring(DbContextOptionsBuilder optionsBuilder)
    {
        if (!optionsBuilder.IsConfigured)
            throw new InvalidOperationException("Configure ConnectionStrings:connection para acessar o MySQL.");
    }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder
            .UseCollation("utf8mb3_general_ci")
            .HasCharSet("utf8mb3");

        modelBuilder.Entity<Categorium>(entity =>
        {
            entity.HasKey(e => e.Idcategoria).HasName("PRIMARY");

            entity.ToTable("categoria");

            entity.Property(e => e.Idcategoria).HasColumnName("idcategoria");
            entity.Property(e => e.Tipo)
                .HasMaxLength(45)
                .HasColumnName("tipo");
        });

        modelBuilder.Entity<Endereco>(entity =>
        {
            entity.HasKey(e => e.Idendereco).HasName("PRIMARY");

            entity.ToTable("endereco");

            entity.HasIndex(e => e.Idfornecedor, "fk_endereco_fornecedor1_idx");

            entity.Property(e => e.Idendereco).HasColumnName("idendereco");
            entity.Property(e => e.Idfornecedor).HasColumnName("idfornecedor");
            entity.Property(e => e.Bairro)
                .HasMaxLength(45)
                .HasColumnName("bairro");
            entity.Property(e => e.Cep)
                .HasMaxLength(8)
                .IsFixedLength()
                .HasColumnName("cep");
            entity.Property(e => e.Cidade)
                .HasMaxLength(45)
                .HasColumnName("cidade");
            entity.Property(e => e.Complemento)
                .HasMaxLength(60)
                .HasColumnName("complemento");
            entity.Property(e => e.Estado)
                .HasMaxLength(45)
                .HasColumnName("estado");
            entity.Property(e => e.Logradouro)
                .HasMaxLength(45)
                .HasColumnName("logradouro");
            entity.Property(e => e.Numero)
                .HasMaxLength(5)
                .IsFixedLength()
                .HasColumnName("numero");
            entity.Property(e => e.Pais)
                .HasMaxLength(45)
                .HasColumnName("pais");

            entity.HasOne(d => d.Fornecedor).WithMany(p => p.Endereco)
                .HasForeignKey(d => d.Idfornecedor)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("fk_endereco_fornecedor1");
        });

        modelBuilder.Entity<Entradum>(entity =>
        {
            entity.HasKey(e => new { e.Identrada, e.Iditem })
                .HasName("PRIMARY")
                .HasAnnotation("MySql:IndexPrefixLength", new[] { 0, 0 });

            entity.ToTable("entrada");
            entity.Property(e => e.Idlocalizacao).HasColumnName("idlocalizacao");

            entity.HasIndex(e => e.Idfornecedor, "fk_entrada_estoque_fornecedor1_idx");

            entity.HasIndex(e => e.Iditem, "fk_entrada_estoque_item1_idx");

            entity.HasIndex(e => e.Idfuncionario, "fk_entrada_funcionario1_idx");

            entity.Property(e => e.Identrada)
                .ValueGeneratedOnAdd()
                .HasColumnName("identrada");
            entity.Property(e => e.Iditem).HasColumnName("iditem");
            entity.Property(e => e.DataValidade).HasColumnName("data_validade");
            entity.Property(e => e.DatahoraE)
                .HasColumnType("datetime")
                .HasColumnName("datahora_e");
            entity.Property(e => e.Idfornecedor).HasColumnName("idfornecedor");
            entity.Property(e => e.Idfuncionario).HasColumnName("idfuncionario");
            entity.Property(e => e.NumLote)
                .HasMaxLength(45)
                .HasColumnName("num_lote");
            entity.Property(e => e.QuantidadeE).HasColumnName("quantidade_e");
            entity.Property(e => e.TipoE)
                .HasMaxLength(45)
                .HasColumnName("tipo_e");

            entity.HasOne(d => d.Fornecedor).WithMany(p => p.Entrada)
                .HasForeignKey(d => d.Idfornecedor)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("fk_entrada_estoque_fornecedor1");

            entity.HasOne(d => d.Item).WithMany(p => p.Entrada)
                .HasForeignKey(d => d.Iditem)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("fk_entrada_estoque_item1");
        });

        modelBuilder.Entity<Estoque>(entity =>
        {
            entity.HasKey(e => new { e.Iditem, e.Idlocalizacao })
                .HasName("PRIMARY")
                .HasAnnotation("MySql:IndexPrefixLength", new[] { 0, 0 });

            entity.ToTable("estoque");

            entity.HasIndex(e => e.Iditem, "fk_estoque_item_idx");

            entity.HasIndex(e => e.Idlocalizacao, "fk_estoque_localizacao1_idx");

            entity.Property(e => e.Iditem).HasColumnName("iditem");
            entity.Property(e => e.Idlocalizacao).HasColumnName("idlocalizacao");
            entity.Property(e => e.EMaximo).HasColumnName("e_maximo");
            entity.Property(e => e.EMinimo).HasColumnName("e_minimo");
            entity.Property(e => e.Saldo).HasColumnName("saldo");

            entity.HasOne(d => d.Item).WithMany(p => p.Estoques)
                .HasForeignKey(d => d.Iditem)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("fk_estoque_item");

            entity.HasOne(d => d.Localizacao).WithMany(p => p.Estoques)
                .HasForeignKey(d => d.Idlocalizacao)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("fk_estoque_localizacao1");
        });

        modelBuilder.Entity<Fornecedor>(entity =>
        {
            entity.HasKey(e => e.Idfornecedor).HasName("PRIMARY");

            entity.ToTable("fornecedor");

            entity.Property(e => e.Idfornecedor).HasColumnName("idfornecedor");
            entity.Property(e => e.Cnpj)
                .HasMaxLength(14)
                .HasColumnName("cnpj");
            entity.Property(e => e.Contato)
                .HasMaxLength(60)
                .HasColumnName("contato");
            entity.Property(e => e.NomeFo)
                .HasMaxLength(45)
                .HasColumnName("nome_fo");
            entity.Property(e => e.StatusFo)
                .HasMaxLength(1)
                .IsFixedLength()
                .HasColumnName("status_fo");
        });

        modelBuilder.Entity<AcessoFuncionario>(entity =>
        {
            entity.ToTable("acesso_funcionario");
            entity.HasKey(a => new { a.Idfuncionario, a.Idsetor });
            entity.Property(a => a.Idfuncionario).HasColumnName("idfuncionario");
            entity.Property(a => a.Idsetor).HasColumnName("idsetor");
            entity.Property(a => a.Usuario).HasMaxLength(40).HasColumnName("usuario");
            entity.Property(a => a.Perfil).HasMaxLength(20).HasColumnName("perfil");
            entity.Property(a => a.Versao).HasMaxLength(32).HasColumnName("versao").IsConcurrencyToken();
            entity.Property(a => a.CodigoMasterExpiraEm).HasColumnName("codigo_master_expira_em");
            entity.Property(a => a.TentativasMaster).HasColumnName("tentativas_master");
            entity.HasIndex(a => a.Usuario).IsUnique().HasDatabaseName("uq_acesso_usuario");
            entity.HasOne(a => a.Funcionario).WithOne(f => f.Acesso)
                .HasForeignKey<AcessoFuncionario>(a => new { a.Idfuncionario, a.Idsetor }).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Funcionario>(entity =>
        {
            entity.HasKey(e => new { e.Idfuncionario, e.Idsetor })
                .HasName("PRIMARY")
                .HasAnnotation("MySql:IndexPrefixLength", new[] { 0, 0 });

            entity.ToTable("funcionario");

            entity.HasIndex(e => e.Idsetor, "fk_funcionario_setor1_idx");

            entity.Property(e => e.Idfuncionario)
                .ValueGeneratedOnAdd()
                .HasColumnName("idfuncionario");
            entity.Property(e => e.Idsetor).HasColumnName("idsetor");
            entity.Property(e => e.Cargo)
                .HasMaxLength(45)
                .HasColumnName("cargo");
            entity.Property(e => e.NomeFu)
                .HasMaxLength(50)
                .HasColumnName("nome_fu");
            entity.Property(e => e.Senha)
                .HasMaxLength(255)
                .HasColumnName("senha");
            entity.Property(e => e.StatusFu)
                .HasMaxLength(1)
                .IsFixedLength()
                .HasColumnName("status_fu");

            entity.HasOne(d => d.Setor).WithMany(p => p.Funcionarios)
                .HasForeignKey(d => d.Idsetor)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("fk_funcionario_setor1");
        });

        modelBuilder.Entity<Item>(entity =>
        {
            entity.HasKey(e => e.Iditem).HasName("PRIMARY");

            entity.ToTable("item");

            entity.HasIndex(e => e.Idcategoria, "fk_item_categoria1_idx");

            entity.Property(e => e.Iditem).HasColumnName("iditem");
            entity.Property(e => e.DescricaoItem)
                .HasMaxLength(100)
                .HasColumnName("descricao_item");
            entity.Property(e => e.Idcategoria).HasColumnName("idcategoria");
            entity.Property(e => e.StatusIt)
                .HasMaxLength(1)
                .IsFixedLength()
                .HasColumnName("status_it");
            entity.Property(e => e.Unidade)
                .HasMaxLength(2)
                .IsFixedLength()
                .HasComment("Sigla de unidade com ate dois caracteres")
                .HasColumnName("unidade");

            entity.HasOne(d => d.Categoria).WithMany(p => p.Items)
                .HasForeignKey(d => d.Idcategoria)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("fk_item_categoria1");
        });

        modelBuilder.Entity<Localizacao>(entity =>
        {
            entity.HasKey(e => e.Idlocalizacao).HasName("PRIMARY");

            entity.ToTable("localizacao");
            entity.Property(e => e.IdEstante).HasColumnName("id_estante");
            entity.HasIndex(e => new { e.Sala, e.IdEstante, e.Andar, e.Posicao },
                "uq_localizacao_coordenadas").IsUnique();

            entity.Property(e => e.Idlocalizacao).HasColumnName("idlocalizacao");
            entity.Property(e => e.Sala)
                .HasMaxLength(4)
                .IsFixedLength()
                .HasColumnName("sala");
            entity.Property(e => e.Posicao)
                .HasMaxLength(4)
                .IsFixedLength()
                .HasColumnName("posicao");
            entity.Property(e => e.Andar)
                .HasMaxLength(4)
                .IsFixedLength()
                .HasColumnName("andar");
            entity.Property(e => e.StatusL)
                .HasMaxLength(1)
                .IsFixedLength()
                .HasColumnName("status_l");
            entity.Property(e => e.DescricaoL)
                .HasMaxLength(45)
                .HasColumnName("descricao_l");
        });

        modelBuilder.Entity<Requisicao>(entity =>
        {
            entity.HasKey(e => e.Idrequisicao)
                .HasName("PRIMARY");

            entity.ToTable("requisicao");
            entity.Property(e => e.Idalmoxarife).HasColumnName("idalmoxarife");

            entity.HasIndex(e => e.Idfuncionario, "fk_saida_funcionario1_idx");

            entity.Property(e => e.Idrequisicao)
                .ValueGeneratedOnAdd()
                .HasColumnName("idrequisicao");
            entity.Property(e => e.Idfuncionario).HasColumnName("idfuncionario");
            entity.Property(e => e.DatahoraS)
                .HasColumnType("datetime")
                .HasColumnName("datahora_s");
            entity.Property(e => e.Justificativa)
                .HasMaxLength(100)
                .HasColumnName("justificativa");
            entity.Property(e => e.TipoS)
                .HasMaxLength(45)
                .HasColumnName("tipo_s");
        });

        modelBuilder.Entity<RequisicaoItem>(entity =>
        {
            entity.HasKey(e => new { e.Iditem, e.Idrequisicao })
                .HasName("PRIMARY")
                .HasAnnotation("MySql:IndexPrefixLength", new[] { 0, 0 });

            entity.ToTable("requisicao_item");
            entity.Property(e => e.Idlocalizacao).HasColumnName("idlocalizacao");

            entity.HasIndex(e => e.Idrequisicao, "fk_movimentacao_item_movimentacao1_idx");

            entity.Property(e => e.Iditem).HasColumnName("iditem");
            entity.Property(e => e.Idrequisicao).HasColumnName("idrequisicao");
            entity.Property(e => e.QuantidadeS).HasColumnName("quantidade_s");

            entity.HasOne(d => d.Item).WithMany(p => p.RequisicaoItems)
                .HasForeignKey(d => d.Iditem)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("fk_movimentacao_item_item1");
            entity.HasOne(d => d.Requisicao).WithMany(p => p.RequisicaoItems)
                .HasForeignKey(d => d.Idrequisicao)
                .HasPrincipalKey(p => p.Idrequisicao)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("fk_movimentacao_item_movimentacao1");
        });

        modelBuilder.Entity<Setor>(entity =>
        {
            entity.HasKey(e => e.Idsetor).HasName("PRIMARY");

            entity.ToTable("setor");

            entity.Property(e => e.Idsetor).HasColumnName("idsetor");
            entity.Property(e => e.NomeSetor)
                .HasMaxLength(45)
                .HasColumnName("nome_setor");
        });

        modelBuilder.Entity<Divergencium>(entity =>
        {
            entity.HasKey(e => e.IdDivergencia).HasName("PRIMARY");

            entity.ToTable("divergencia");

            entity.HasIndex(e => new { e.Iditem, e.Idlocalizacao }, "fk_divergencia_estoque1_idx");

            entity.Property(e => e.IdDivergencia).HasColumnName("id_divergencia");
            entity.Property(e => e.Descricao)
                .HasMaxLength(500)
                .HasColumnName("descricao");
            entity.Property(e => e.Iditem).HasColumnName("iditem");
            entity.Property(e => e.Idlocalizacao).HasColumnName("idlocalizacao");
            entity.Property(e => e.SaldoFisico).HasColumnName("saldo_fisico");
            entity.Property(e => e.SaldoSistema).HasColumnName("saldo_sistema");

            entity.HasOne(d => d.Estoque).WithMany(p => p.Divergencia)
                .HasForeignKey(d => new { d.Iditem, d.Idlocalizacao })
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("fk_divergencia_estoque1");
        });

        modelBuilder.Entity<Inventario>(entity =>
        {
            entity.HasKey(e => e.Idinventario).HasName("PRIMARY");

            entity.ToTable("inventario");

            entity.HasIndex(e => e.Idfuncionario, "fk_inventario_funcionario1_idx");

            entity.HasIndex(e => e.Idlocalizacao, "fk_inventario_localizacao1_idx");

            entity.Property(e => e.Idinventario).HasColumnName("idinventario");
            entity.Property(e => e.DatahoraFim)
                .HasColumnType("datetime")
                .HasColumnName("datahora_fim");
            entity.Property(e => e.DatahoraInicio)
                .HasColumnType("datetime")
                .HasColumnName("datahora_inicio");
            entity.Property(e => e.Idfuncionario).HasColumnName("idfuncionario");
            entity.Property(e => e.Idlocalizacao).HasColumnName("idlocalizacao");
            entity.Property(e => e.StatusI)
                .HasMaxLength(1)
                .IsFixedLength()
                .HasColumnName("status_i");

            entity.HasOne(d => d.Localizacao).WithMany(p => p.Inventarios)
                .HasForeignKey(d => d.Idlocalizacao)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("fk_inventario_localizacao1");

            entity.HasMany(d => d.Divergencia).WithMany(p => p.Inventarios)
                .UsingEntity<Dictionary<string, object>>(
                    "InventarioDivergencium",
                    r => r.HasOne<Divergencium>().WithMany()
                        .HasForeignKey("IdDivergencia")
                        .OnDelete(DeleteBehavior.ClientSetNull)
                        .HasConstraintName("fk_inventario_divergencia_divergencia1"),
                    l => l.HasOne<Inventario>().WithMany()
                        .HasForeignKey("Idinventario")
                        .OnDelete(DeleteBehavior.ClientSetNull)
                        .HasConstraintName("fk_inventario_divergencia_inventario1"),
                    j =>
                    {
                        j.HasKey("Idinventario", "IdDivergencia")
                            .HasName("PRIMARY")
                            .HasAnnotation("MySql:IndexPrefixLength", new[] { 0, 0 });
                        j.ToTable("inventario_divergencia");
                        j.HasIndex(new[] { "IdDivergencia" }, "fk_inventario_divergencia_divergencia1_idx");
                        j.IndexerProperty<int>("Idinventario").HasColumnName("idinventario");
                        j.IndexerProperty<int>("IdDivergencia").HasColumnName("id_divergencia");
                    });
        });

        modelBuilder.Entity<AlertaBanco>(entity =>
        {
            entity.ToTable("alerta");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Id).HasColumnName("id").ValueGeneratedOnAdd();
            entity.Property(e => e.Chave).HasColumnName("chave").HasMaxLength(80);
            entity.Property(e => e.Tipo).HasColumnName("tipo").HasMaxLength(32);
            entity.Property(e => e.Gravidade).HasColumnName("gravidade").HasMaxLength(10);
            entity.Property(e => e.Estado).HasColumnName("estado").HasMaxLength(10);
            entity.Property(e => e.DetectadoEm).HasColumnName("detectado_em");
            entity.Property(e => e.ResolvidoEm).HasColumnName("resolvido_em");
            entity.Property(e => e.MotivoEncerramento).HasColumnName("motivo_encerramento").HasMaxLength(600);
            entity.Property(e => e.Titulo).HasColumnName("titulo").HasMaxLength(100);
            entity.Property(e => e.Descricao).HasColumnName("descricao").HasMaxLength(500);
            entity.Property(e => e.IdItem).HasColumnName("id_item");
            entity.Property(e => e.IdLocalizacao).HasColumnName("id_localizacao");
            entity.Property(e => e.Endereco).HasColumnName("endereco").HasMaxLength(150);
            entity.Property(e => e.Unidade).HasColumnName("unidade").HasMaxLength(2);
            entity.Property(e => e.Saldo).HasColumnName("saldo");
            entity.Property(e => e.Minimo).HasColumnName("minimo");
            entity.Property(e => e.Maximo).HasColumnName("maximo");
            entity.Property(e => e.IdInventario).HasColumnName("id_inventario");
            entity.Property(e => e.IdDivergencia).HasColumnName("id_divergencia");
            entity.Property(e => e.SaldoSistema).HasColumnName("saldo_sistema");
            entity.Property(e => e.QuantidadeContada).HasColumnName("quantidade_contada");
            entity.Property(e => e.Diferenca).HasColumnName("diferenca");
            entity.Property(e => e.ObservacaoInventario).HasColumnName("observacao_inventario").HasMaxLength(500);
            entity.HasIndex(e => e.Chave);
            entity.HasMany(e => e.Contramedidas).WithOne().HasForeignKey(c => c.IdAlerta).OnDelete(DeleteBehavior.Restrict);
        });
        modelBuilder.Entity<ContramedidaBanco>(entity =>
        {
            entity.ToTable("contramedida");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Id).HasColumnName("id").ValueGeneratedOnAdd();
            entity.Property(e => e.IdAlerta).HasColumnName("id_alerta");
            entity.Property(e => e.Descricao).HasColumnName("descricao").HasMaxLength(600);
            entity.Property(e => e.Responsavel).HasColumnName("responsavel").HasMaxLength(100);
            entity.Property(e => e.Tipo).HasColumnName("tipo").HasMaxLength(10);
            entity.Property(e => e.RegistradaEm).HasColumnName("registrada_em");
            entity.HasOne(e => e.Movimento).WithOne(m => m.Contramedida)
                .HasForeignKey<ContramedidaMovimento>(m => m.IdContramedida).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<ContramedidaMovimento>(entity =>
        {
            entity.ToTable("contramedida_movimento");
            entity.HasKey(m => m.IdContramedida);
            entity.Property(m => m.IdContramedida).HasColumnName("id_contramedida").ValueGeneratedNever();
            // MySqlConnector lê CHAR(36) como Guid. Use o mesmo tipo no modelo.
            entity.Property(m => m.ChaveOperacao).HasColumnName("chave_operacao").HasColumnType("char(36)");
            entity.Property(m => m.Quantidade).HasColumnName("quantidade");
            entity.HasIndex(m => m.ChaveOperacao).IsUnique();
        });

        modelBuilder.Entity<PlantaConfig>(e =>
        {
            e.ToTable("planta_config");
            e.HasKey(p => p.Id);
            e.Property(p => p.Id).HasColumnName("id").ValueGeneratedNever();
            e.Property(p => p.Revisao).HasColumnName("revisao").IsConcurrencyToken();
            e.Property(p => p.Dados).HasColumnName("dados").HasColumnType("longtext");
        });
        OnModelCreatingPartial(modelBuilder);
    }


    partial void OnModelCreatingPartial(ModelBuilder modelBuilder);
}
